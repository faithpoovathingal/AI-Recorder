/* TinyASR JNI bridge for AI Recorder Android (arm64-v8a)
 * Pure C wrapper around tinyasr.h — handles model loading, context biasing,
 * chunked file decoding with progress, and clean paragraph JSON output.
 */
#include <jni.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <android/log.h>
#include "tinyasr.h"

#define LOG_TAG "TinyAsrJNI"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

static char *dup_jstr(JNIEnv *env, jstring s) {
    if (!s) return NULL;
    const char *utf = (*env)->GetStringUTFChars(env, s, NULL);
    if (!utf) return NULL;
    size_t len = strlen(utf);
    char *copy = (char *)malloc(len + 1);
    if (copy) memcpy(copy, utf, len + 1);
    (*env)->ReleaseStringUTFChars(env, s, utf);
    return copy;
}

JNIEXPORT jint JNICALL
Java_com_faithpoovathingal_airecorder_data_asr_TinyAsrNative_version(JNIEnv *env, jclass cls) {
    return (jint)tinyasr_version();
}

JNIEXPORT jstring JNICALL
Java_com_faithpoovathingal_airecorder_data_asr_TinyAsrNative_transcribePcmFile(
        JNIEnv *env, jclass cls,
        jstring jModelPath, jstring jVadPath, jstring jParaPath,
        jstring jPcmPath, jstring jLang, jstring jContext,
        jint beam, jint threads) {
    char *modelPath = dup_jstr(env, jModelPath);
    char *vadPath = dup_jstr(env, jVadPath);
    char *paraPath = dup_jstr(env, jParaPath);
    char *pcmPath = dup_jstr(env, jPcmPath);
    char *lang = dup_jstr(env, jLang);
    char *context = dup_jstr(env, jContext);

    char err[512] = {0};
    tinyasr_models *m = tinyasr_load_file(modelPath, vadPath, err, sizeof err);
    if (!m) {
        LOGE("tinyasr_load_file failed: %s", err);
        free(modelPath); free(vadPath); free(paraPath); free(pcmPath); free(lang); free(context);
        return (*env)->NewStringUTF(env, "");
    }
    if (paraPath && paraPath[0]) {
        if (!tinyasr_set_para_file(m, paraPath, err, sizeof err)) {
            LOGE("tinyasr_set_para_file warning: %s", err);
        }
    }
    tinyasr_set_threads(m, threads > 0 ? (uint32_t)threads : 2);

    FILE *af = fopen(pcmPath, "rb");
    if (!af) {
        LOGE("fopen failed for PCM: %s", pcmPath);
        tinyasr_free(m);
        free(modelPath); free(vadPath); free(paraPath); free(pcmPath); free(lang); free(context);
        return (*env)->NewStringUTF(env, "");
    }

    tinyasr_file *f = tinyasr_file_new(m, lang ? lang : "ml", beam > 0 ? (uint32_t)beam : 4, err, sizeof err);
    if (!f) {
        LOGE("tinyasr_file_new failed: %s", err);
        fclose(af);
        tinyasr_free(m);
        free(modelPath); free(vadPath); free(paraPath); free(pcmPath); free(lang); free(context);
        return (*env)->NewStringUTF(env, "");
    }
    if (context && context[0]) {
        tinyasr_file_set_context(f, context, NULL, NULL, 1.5f);
    }

    /* Dynamic output JSON buffer */
    size_t cap = 65536;
    size_t len = 0;
    char *out = (char *)malloc(cap);
    if (out) { out[len++] = '['; out[len] = '\0'; }
    int first = 1;

    const size_t CHUNK = 16000 * 10;
    float *buf = (float *)malloc(CHUNK * sizeof(float));

    #define APPEND_JSON(js) do { \
        if (js && out) { \
            size_t jlen = strlen(js); \
            size_t need = len + jlen + 4; \
            if (need > cap) { \
                while (cap < need) cap *= 2; \
                char *n = (char *)realloc(out, cap); \
                if (!n) break; \
                out = n; \
            } \
            if (!first) out[len++] = ','; \
            memcpy(out + len, js, jlen); \
            len += jlen; \
            out[len] = '\0'; \
            first = 0; \
        } \
    } while (0)

    if (buf && out) {
        size_t n;
        while ((n = fread(buf, sizeof(float), CHUNK, af)) > 0) {
            tinyasr_file_push(f, buf, n);
            const char *js;
            while ((js = tinyasr_file_next(f)) != NULL) {
                APPEND_JSON(js);
            }
        }
        tinyasr_file_finish(f);
        const char *js;
        while ((js = tinyasr_file_next(f)) != NULL) {
            APPEND_JSON(js);
        }
        if (len + 2 <= cap) {
            out[len++] = ']';
            out[len] = '\0';
        }
    }

    #undef APPEND_JSON
    fclose(af);
    free(buf);
    tinyasr_file_free(f);
    tinyasr_free(m);
    free(modelPath); free(vadPath); free(paraPath); free(pcmPath); free(lang); free(context);

    jstring res = (*env)->NewStringUTF(env, out ? out : "[]");
    free(out);
    return res;
}
