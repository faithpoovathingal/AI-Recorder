LOCAL_PATH := $(call my-dir)

    include $(CLEAR_VARS)

    LOCAL_MODULE        := androidlame
    LOCAL_SRC_FILES     := AndroidLame.c \
    ./libmp3lame/bitstream.c \
    ./libmp3lame/encoder.c \
    ./libmp3lame/fft.c \
    ./libmp3lame/gain_analysis.c \
    ./libmp3lame/id3tag.c \
    ./libmp3lame/lame.c \
    ./libmp3lame/mpglib_interface.c \
    ./libmp3lame/newmdct.c \
    ./libmp3lame/presets.c \
    ./libmp3lame/psymodel.c \
    ./libmp3lame/quantize.c \
    ./libmp3lame/quantize_pvt.c \
    ./libmp3lame/reservoir.c \
    ./libmp3lame/set_get.c \
    ./libmp3lame/tables.c \
    ./libmp3lame/takehiro.c \
    ./libmp3lame/util.c \
    ./libmp3lame/vbrquantize.c \
    ./libmp3lame/VbrTag.c \
    ./libmp3lame/version.c

    LOCAL_LDLIBS := -llog
    LOCAL_CFLAGS = -DSTDC_HEADERS

    include $(BUILD_SHARED_LIBRARY)

    # JNI shim over the sherpa-onnx C-API (dlopen at runtime; no STL)
    include $(CLEAR_VARS)
    LOCAL_MODULE := airecorder-sep
    LOCAL_SRC_FILES := SourceSeparation.c
    LOCAL_LDLIBS := -llog -ldl
    include $(BUILD_SHARED_LIBRARY)

    # DTTNet: KissFFT STFT/iSTFT + ONNX Runtime (dlopen libonnxruntime.so)
    include $(CLEAR_VARS)
    LOCAL_MODULE := airecorder-dtt
    LOCAL_SRC_FILES := Dttnet.c kissfft/kiss_fft.c kissfft/kiss_fftr.c
    LOCAL_C_INCLUDES := $(LOCAL_PATH)/kissfft $(LOCAL_PATH)/ort
    LOCAL_LDLIBS := -llog -ldl -lm
    include $(BUILD_SHARED_LIBRARY)