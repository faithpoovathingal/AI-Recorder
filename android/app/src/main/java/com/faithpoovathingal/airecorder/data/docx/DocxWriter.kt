package com.faithpoovathingal.airecorder.data.docx

import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

object DocxWriter {

    fun write(markdownText: String, outputFile: File, customTitle: String? = null) {
        val lines = markdownText.lines()
        var title = customTitle.orEmpty()
        var subtitle = ""
        val paragraphs = mutableListOf<Pair<String?, String>>() // Pair(speaker, text)

        for (rawLine in lines) {
            val line = rawLine.trim()
            if (line.isBlank()) continue

            if (line.startsWith("# ")) {
                if (title.isBlank()) title = line.removePrefix("# ").trim()
                continue
            }
            if (line.startsWith("<u>") && line.endsWith("</u>")) {
                if (subtitle.isBlank()) subtitle = line.removeSurrounding("<u>", "</u>").trim()
                continue
            }
            if (line.startsWith("## ")) {
                if (subtitle.isBlank()) subtitle = line.removePrefix("## ").trim()
                continue
            }

            // Check speaker pattern e.g. "**വ്യക്തി 1:** text" or "വ്യക്തി 1: text"
            val boldSpeakerMatch = Regex("""^\*\*(.+?):\*\*\s*(.*)$""").find(line)
            val plainSpeakerMatch = Regex("""^([^:]{2,30}):\s*(.*)$""").find(line)

            when {
                boldSpeakerMatch != null -> {
                    val speaker = boldSpeakerMatch.groupValues[1].trim()
                    val text = boldSpeakerMatch.groupValues[2].trim()
                    paragraphs.add(Pair(speaker, text))
                }
                plainSpeakerMatch != null && (plainSpeakerMatch.groupValues[1].contains("വ്യക്തി") || plainSpeakerMatch.groupValues[1].contains("Speaker") || plainSpeakerMatch.groupValues[1].length < 25) -> {
                    val speaker = plainSpeakerMatch.groupValues[1].trim()
                    val text = plainSpeakerMatch.groupValues[2].trim()
                    paragraphs.add(Pair(speaker, text))
                }
                else -> {
                    // Regular narrative paragraph
                    val clean = line.replace("**", "").replace("*", "")
                    paragraphs.add(Pair(null, clean))
                }
            }
        }

        if (title.isBlank()) title = "മലയാളം സംഭാഷണം"
        if (subtitle.isBlank()) subtitle = "രണ്ടു വ്യക്തികൾ തമ്മിലുള്ള ചരിത്രപരവും അനുഭവപരവുമായ സംഭാഷണം"

        val docxBytes = buildDocx(title, subtitle, paragraphs)
        outputFile.parentFile?.mkdirs()
        FileOutputStream(outputFile).use { it.write(docxBytes) }
    }

    private fun escapeXml(str: String): String {
        return str.replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
            .replace("'", "&apos;")
    }

    private fun buildDocx(title: String, subtitle: String, paragraphs: List<Pair<String?, String>>): ByteArray {
        val contentTypes = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>"""

        val rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""

        val docRels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>"""

        val styles = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Noto Sans Malayalam" w:hAnsi="Noto Sans Malayalam" w:cs="Noto Sans Malayalam"/>
        <w:sz w:val="24"/>
        <w:lang w:val="ml-IN"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
</w:styles>"""

        val body = StringBuilder()

        // Top tag header
        body.append("""<w:p>
          <w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr>
          <w:r><w:rPr><w:color w:val="666666"/><w:sz w:val="18"/><w:spacing w:val="40"/></w:rPr>
          <w:t>ഓ ഡി യോ   സം ഭാ ഷ ണം   •   ലി ഖി ത രൂ പം   ( A U D I O   T R A N S C R I P T )</w:t></w:r>
        </w:p>""")

        // Title
        body.append("""<w:p>
          <w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr>
          <w:r><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="111111"/></w:rPr>
          <w:t>${escapeXml(title)}</w:t></w:r>
        </w:p>""")

        // Subtitle
        if (subtitle.isNotBlank()) {
            body.append("""<w:p>
              <w:pPr><w:spacing w:after="360"/></w:pPr>
              <w:r><w:rPr><w:u w:val="single"/><w:sz w:val="24"/><w:color w:val="333333"/></w:rPr>
              <w:t>${escapeXml(subtitle)}</w:t></w:r>
            </w:p>""")
        }

        // Paragraphs
        for ((speaker, text) in paragraphs) {
            body.append("""<w:p>
              <w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr>""")
            if (speaker != null) {
                body.append("""<w:r><w:rPr><w:b/><w:color w:val="000000"/></w:rPr><w:t xml:space="preserve">${escapeXml(speaker)}: </w:t></w:r>""")
            }
            body.append("""<w:r><w:rPr><w:color w:val="222222"/></w:rPr><w:t>${escapeXml(text)}</w:t></w:r>
            </w:p>""")
        }

        val documentXml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    $body
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>"""

        val out = java.io.ByteArrayOutputStream()
        ZipOutputStream(out).use { zip ->
            zip.putNextEntry(ZipEntry("[Content_Types].xml"))
            zip.write(contentTypes.toByteArray(Charsets.UTF_8))
            zip.closeEntry()

            zip.putNextEntry(ZipEntry("_rels/.rels"))
            zip.write(rels.toByteArray(Charsets.UTF_8))
            zip.closeEntry()

            zip.putNextEntry(ZipEntry("word/_rels/document.xml.rels"))
            zip.write(docRels.toByteArray(Charsets.UTF_8))
            zip.closeEntry()

            zip.putNextEntry(ZipEntry("word/styles.xml"))
            zip.write(styles.toByteArray(Charsets.UTF_8))
            zip.closeEntry()

            zip.putNextEntry(ZipEntry("word/document.xml"))
            zip.write(documentXml.toByteArray(Charsets.UTF_8))
            zip.closeEntry()
        }
        return out.toByteArray()
    }
}
