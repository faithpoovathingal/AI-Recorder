/* tinyasr-cli: standalone offline ASR runner for AI Recorder Companion (Desktop)
 * Usage: tinyasr-cli <model.tzf> <silero_vad.onnx> <tinypar.tpar|""> <audio.f32> <out.json> <lang> [beam] [threads] [contextTitle]
 * Audio must be raw mono 16kHz float32 little-endian PCM.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "tinyasr.h"

static double now_sec(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec + ts.tv_nsec * 1e-9;
}

int main(int argc, char **argv) {
    if (argc < 7) {
        fprintf(stderr, "Usage: %s <tzf> <vad> <tpar> <audio.f32> <out.json> <lang> [beam] [threads] [context]\n", argv[0]);
        return 1;
    }
    const char *tzf = argv[1];
    const char *vad = argv[2];
    const char *tpar = argv[3];
    const char *audio = argv[4];
    const char *out_path = argv[5];
    const char *lang = argv[6];
    uint32_t beam = (argc >= 8) ? (uint32_t)atoi(argv[7]) : 4;
    uint32_t threads = (argc >= 9) ? (uint32_t)atoi(argv[8]) : 4;
    const char *context_title = (argc >= 10) ? argv[9] : NULL;
    if (beam == 0) beam = 4;
    if (threads == 0) threads = 4;

    char err[512] = {0};
    tinyasr_models *m = tinyasr_load_file(tzf, vad, err, sizeof err);
    if (!m) {
        fprintf(stderr, "tinyasr load failed: %s\n", err);
        return 2;
    }
    if (tpar && tpar[0]) {
        if (!tinyasr_set_para_file(m, tpar, err, sizeof err)) {
            fprintf(stderr, "tinypar warning: %s\n", err);
        }
    }
    tinyasr_set_threads(m, threads);

    FILE *af = fopen(audio, "rb");
    if (!af) {
        perror("open audio");
        tinyasr_free(m);
        return 3;
    }
    fseek(af, 0, SEEK_END);
    long bytes = ftell(af);
    fseek(af, 0, SEEK_SET);
    double audio_sec = (double)(bytes / 4) / 16000.0;

    tinyasr_file *f = tinyasr_file_new(m, lang, beam, err, sizeof err);
    if (!f) {
        fprintf(stderr, "tinyasr file_new failed for lang=%s: %s\n", lang, err);
        fclose(af);
        tinyasr_free(m);
        return 4;
    }
    if (context_title && context_title[0]) {
        tinyasr_file_set_context(f, context_title, NULL, NULL, 1.5f);
    }

    FILE *of = fopen(out_path, "wb");
    if (!of) {
        perror("open out");
        tinyasr_file_free(f);
        fclose(af);
        tinyasr_free(m);
        return 5;
    }

    fprintf(of, "[\n");
    int first = 1;
    const size_t CHUNK = 16000 * 10; /* 10s chunks */
    float *buf = (float *)malloc(CHUNK * sizeof(float));
    if (!buf) {
        fclose(of);
        tinyasr_file_free(f);
        fclose(af);
        tinyasr_free(m);
        return 6;
    }

    double t_start = now_sec();
    size_t n;
    while ((n = fread(buf, sizeof(float), CHUNK, af)) > 0) {
        tinyasr_file_push(f, buf, n);
        const char *js;
        while ((js = tinyasr_file_next(f)) != NULL) {
            if (!first) fprintf(of, ",\n");
            fprintf(of, "%s", js);
            first = 0;
        }
        float pct = tinyasr_file_progress(f);
        if (pct >= 0.0f) {
            fprintf(stderr, "PROGRESS %.0f\n", pct * 100.0f);
            fflush(stderr);
        }
    }
    tinyasr_file_finish(f);
    const char *js;
    while ((js = tinyasr_file_next(f)) != NULL) {
        if (!first) fprintf(of, ",\n");
        fprintf(of, "%s", js);
        first = 0;
    }
    double t_dec = now_sec() - t_start;
    fprintf(of, "\n]\n");

    fclose(of);
    fclose(af);
    free(buf);
    tinyasr_file_free(f);
    tinyasr_free(m);

    fprintf(stderr, "DONE audio=%.2fs decode=%.3fs speed=%.1fx_RT\n",
            audio_sec, t_dec, audio_sec / (t_dec > 0.0 ? t_dec : 1e-6));
    return 0;
}
