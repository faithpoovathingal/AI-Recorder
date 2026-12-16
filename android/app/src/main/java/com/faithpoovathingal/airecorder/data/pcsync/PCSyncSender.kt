package com.faithpoovathingal.airecorder.data.pcsync

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.util.Log
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume

/**
 * Sends transcript files from the phone to theAIRecorder Companion desktop app
 * over the local Wi-Fi network. The PC app registers an NSD (mDNS/Bonjour) service
 * `_aircompanion._tcp` so the phone can discover it without typing any IP.
 */
object PCSyncSender {

    private const val TAG = "PCSyncSender"
    private const val SERVICE_TYPE = "_aircompanion._tcp."
    private const val SYNC_PORT = 8971

    data class DiscoveredPC(val name: String, val host: InetAddress, val port: Int)

    suspend fun discoverPC(context: Context, timeoutMs: Long = 4000): DiscoveredPC? {
        val nsdResult = discoverViaNsd(context, timeoutMs)
        if (nsdResult != null) return nsdResult
        return scanSubnet(context)
    }

    private suspend fun discoverViaNsd(context: Context, timeoutMs: Long): DiscoveredPC? =
        suspendCancellableCoroutine { cont ->
            val nsdManager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
            var found = false

            val resolveListener = object : NsdManager.ResolveListener {
                override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {
                    Log.w(TAG, "NSD resolve failed: $errorCode")
                }
                override fun onServiceResolved(info: NsdServiceInfo) {
                    val host = info.host ?: return
                    val pc = DiscoveredPC(
                        name = info.serviceName,
                        host = host,
                        port = info.port.takeIf { it > 0 } ?: SYNC_PORT,
                    )
                    if (!found) {
                        found = true
                        if (cont.isActive) cont.resume(pc)
                    }
                }
            }

            val discoveryListener = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(regType: String) {
                    Log.d(TAG, "NSD discovery started")
                }
                override fun onDiscoveryStopped(serviceType: String) {}
                override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                    Log.w(TAG, "NSD start failed: $errorCode")
                    if (!found && cont.isActive) cont.resume(null)
                }
                override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
                override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                    if (found) return
                    Log.d(TAG, "NSD found service: ${serviceInfo.serviceName}")
                    runCatching { nsdManager.resolveService(serviceInfo, resolveListener) }
                }
                override fun onServiceLost(serviceInfo: NsdServiceInfo) {}
            }

            try {
                nsdManager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discoveryListener)
            } catch (t: Throwable) {
                Log.w(TAG, "NSD discovery error: ${t.message}")
                if (cont.isActive) cont.resume(null)
            }

            // Timeout: stop discovery and fall through (subnet scan will run next)
            Thread {
                Thread.sleep(timeoutMs)
                runCatching { nsdManager.stopServiceDiscovery(discoveryListener) }
                if (!found && cont.isActive) cont.resume(null)
            }.start()
        }

    /**
     * Direct-scan fallback: tries common home-router IPs on port 8971 if NSD fails.
     * Checks the phone's own subnet (/24).
     */
    suspend fun scanSubnet(context: Context, timeoutPerHostMs: Int = 120): DiscoveredPC? =
        withContext(Dispatchers.IO) {
            val localIp = localIpAddress() ?: return@withContext null
            val prefix = localIp.substringBeforeLast('.')
            val candidates = (1..254).map { "$prefix.$it" }

            for (ip in candidates) {
                if (ip == localIp) continue
                try {
                    val socket = java.net.Socket()
                    socket.connect(java.net.InetSocketAddress(ip, SYNC_PORT), timeoutPerHostMs)
                    socket.close()
                    return@withContext DiscoveredPC("PC ($ip)", InetAddress.getByName(ip), SYNC_PORT)
                } catch (_: Throwable) {
                    // not a match, keep scanning
                }
            }
            null
        }

    private fun localIpAddress(): String? {
        return runCatching {
            java.net.NetworkInterface.getNetworkInterfaces().toList()
                .filter { it.isUp && !it.isLoopback }
                .flatMap { it.inetAddresses.toList() }
                .firstOrNull { it is InetAddress && it.hostAddress?.contains('.') == true && !it.isLoopbackAddress }
                ?.hostAddress
        }.getOrNull()
    }

    suspend fun sendFile(pc: DiscoveredPC, file: File, displayName: String? = null): Boolean =
        withContext(Dispatchers.IO) {
            val name = displayName ?: file.name
            try {
                val url = URL("http://${pc.host.hostAddress}:${pc.port}/upload?name=${java.net.URLEncoder.encode(name, "UTF-8")}")
                val conn = url.openConnection() as HttpURLConnection
                conn.requestMethod = "POST"
                conn.doOutput = true
                conn.connectTimeout = 5000
                conn.readTimeout = 30000
                conn.setFixedLengthStreamingMode(file.length())
                FileInputStream(file).use { input -> conn.outputStream.use { out -> input.copyTo(out) } }

                val ok = conn.responseCode in 200..299
                conn.disconnect()
                ok
            } catch (t: Throwable) {
                Log.e(TAG, "Send failed: ${t.message}")
                false
            }
        }

    /** One-call helper: discover PC (NSD then subnet scan), then upload. */
    suspend fun sendTranscriptToPC(context: Context, file: File): Result<String> = withContext(Dispatchers.IO) {
        val pc = discoverPC(context) ?: scanSubnet(context)
        if (pc == null) {
            return@withContext Result.failure(Exception("No PC withAIRecorder Companion found on this Wi-Fi network. Make sure the Companion app is open on the laptop and both devices are on the same Wi-Fi."))
        }
        val ok = sendFile(pc, file)
        if (ok) Result.success(pc.name)
        else Result.failure(Exception("Could not send to ${pc.name}. Check the Wi-Fi connection and try again."))
    }
}
