package com.faithpoovathingal.airecorder.data.pdf

import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.text.Layout
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextPaint
import android.text.style.StyleSpan
import android.util.Log
import java.io.File
import java.io.FileOutputStream

object PdfDocumentExporter {

    fun exportToPdf(title: String, subtitle: String, markdownText: String, outputFile: File): Boolean {
        return try {
            val doc = PdfDocument()

            // A4 dimensions in points at 72 DPI: 595 x 842 pt
            val pageWidth = 595
            val pageHeight = 842
            val marginX = 46
            val marginTop = 40
            val marginBottom = 45
            val contentWidth = pageWidth - (marginX * 2)

            val malayalamTypeface = Typeface.create("Noto Sans Malayalam", Typeface.NORMAL)
            val malayalamBold = Typeface.create("Noto Sans Malayalam", Typeface.BOLD)
            val malayalamItalic = Typeface.create("Noto Sans Malayalam", Typeface.ITALIC)

            val paintTitle = TextPaint().apply {
                color = Color.BLACK
                textSize = 15f
                typeface = malayalamBold
                isAntiAlias = true
            }

            val paintSubtitle = TextPaint().apply {
                color = Color.rgb(60, 60, 60)
                textSize = 10.5f
                typeface = malayalamItalic
                isAntiAlias = true
                isUnderlineText = true
            }

            val paintHeader = TextPaint().apply {
                color = Color.rgb(100, 100, 100)
                textSize = 8f
                typeface = malayalamTypeface
                isAntiAlias = true
            }

            val paintBody = TextPaint().apply {
                color = Color.rgb(25, 25, 25)
                textSize = 10f
                typeface = malayalamTypeface
                isAntiAlias = true
            }

            val paintFooter = TextPaint().apply {
                color = Color.rgb(110, 110, 110)
                textSize = 8f
                typeface = malayalamTypeface
                isAntiAlias = true
            }

            val linePaint = Paint().apply {
                color = Color.rgb(215, 215, 215)
                strokeWidth = 0.7f
            }

            // Parse lines into paragraphs
            val paragraphs = mutableListOf<CharSequence>()
            val lines = markdownText.lines()

            for (rawLine in lines) {
                val line = rawLine.trim()
                if (line.isBlank() || line.startsWith("# ") || (line.startsWith("<u>") && line.endsWith("</u>"))) continue

                val spannable = SpannableStringBuilder()
                val boldMatch = Regex("""^\*\*(.+?):\*\*\s*(.*)$""").find(line)
                val plainMatch = Regex("""^([^:]{2,30}):\s*(.*)$""").find(line)

                when {
                    boldMatch != null -> {
                        val spk = boldMatch.groupValues[1]
                        val txt = boldMatch.groupValues[2]
                        spannable.append(spk + ": ")
                        spannable.setSpan(
                            StyleSpan(Typeface.BOLD),
                            0,
                            spk.length + 2,
                            Spanned.SPAN_EXCLUSIVE_EXCLUSIVE,
                        )
                        spannable.append(txt)
                    }
                    plainMatch != null && (plainMatch.groupValues[1].contains("വ്യക്തി") || plainMatch.groupValues[1].contains("Speaker") || plainMatch.groupValues[1].length < 25) -> {
                        val spk = plainMatch.groupValues[1]
                        val txt = plainMatch.groupValues[2]
                        spannable.append(spk + ": ")
                        spannable.setSpan(
                            StyleSpan(Typeface.BOLD),
                            0,
                            spk.length + 2,
                            Spanned.SPAN_EXCLUSIVE_EXCLUSIVE,
                        )
                        spannable.append(txt)
                    }
                    else -> {
                        spannable.append(line.replace("**", "").replace("*", ""))
                    }
                }
                paragraphs.add(spannable)
            }

            // Layout paragraphs into StaticLayout objects
            val layouts = paragraphs.map { p ->
                StaticLayout.Builder.obtain(p, 0, p.length, paintBody, contentWidth)
                    .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                    .setLineSpacing(2.5f, 1.15f)
                    .setIncludePad(false)
                    .build()
            }

            var pageNumber = 1
            var page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create())
            var canvas = page.canvas
            var currentY = marginTop.toFloat()

            fun drawHeader() {
                val headerText = "ഓ ഡി യോ   സം ഭാ ഷ ണം   •   ലി ഖി ത രൂ പം   ( A U D I O   T R A N S C R I P T )"
                val headerWidth = paintHeader.measureText(headerText)
                canvas.drawText(headerText, (pageWidth - headerWidth) / 2f, currentY + 8f, paintHeader)
                currentY += 15f
                canvas.drawLine(marginX.toFloat(), currentY, (pageWidth - marginX).toFloat(), currentY, linePaint)
                currentY += 16f
            }

            fun drawTitleBlock() {
                if (title.isNotBlank()) {
                    val titleLayout = StaticLayout.Builder.obtain(title, 0, title.length, paintTitle, contentWidth)
                        .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                        .setIncludePad(false)
                        .build()
                    canvas.save()
                    canvas.translate(marginX.toFloat(), currentY)
                    titleLayout.draw(canvas)
                    canvas.restore()
                    currentY += titleLayout.height + 8f
                }

                if (subtitle.isNotBlank()) {
                    val subLayout = StaticLayout.Builder.obtain(subtitle, 0, subtitle.length, paintSubtitle, contentWidth)
                        .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                        .setIncludePad(false)
                        .build()
                    canvas.save()
                    canvas.translate(marginX.toFloat(), currentY)
                    subLayout.draw(canvas)
                    canvas.restore()
                    currentY += subLayout.height + 14f
                }
            }

            drawHeader()
            drawTitleBlock()

            for (layout in layouts) {
                if (currentY + layout.height > pageHeight - marginBottom) {
                    val footerText = "മലയാളം സംഭാഷണം ലിഖിതരൂപം   ·   Page $pageNumber"
                    val footerWidth = paintFooter.measureText(footerText)
                    canvas.drawText(footerText, (pageWidth - footerWidth) / 2f, pageHeight - 20f, paintFooter)

                    doc.finishPage(page)
                    pageNumber++
                    page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create())
                    canvas = page.canvas
                    currentY = marginTop.toFloat()
                    drawHeader()
                }

                canvas.save()
                canvas.translate(marginX.toFloat(), currentY)
                layout.draw(canvas)
                canvas.restore()
                currentY += layout.height + 9f
            }

            val footerText = "മലയാളം സംഭാഷണം ലിഖിതരൂപം   ·   Page $pageNumber"
            val footerWidth = paintFooter.measureText(footerText)
            canvas.drawText(footerText, (pageWidth - footerWidth) / 2f, pageHeight - 20f, paintFooter)
            doc.finishPage(page)

            outputFile.parentFile?.mkdirs()
            FileOutputStream(outputFile).use { out ->
                doc.writeTo(out)
            }
            doc.close()
            outputFile.exists() && outputFile.length() > 0
        } catch (e: Throwable) {
            Log.e("PdfDocumentExporter", "PDF creation failed", e)
            false
        }
    }
}
