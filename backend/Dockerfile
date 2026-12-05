FROM nvidia/cuda:12.1.1-cudnn8-runtime-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive
ENV PYTHONUNBUFFERED=1
ENV LIVEPORTRAIT_SOURCE_DIR=/opt/LivePortrait
ENV LIVEPORTRAIT_WEIGHTS_DIR=/opt/LivePortrait/pretrained_weights
ENV LIVEPORTRAIT_INPUT_DIR=/workspace/data/inputs
ENV LIVEPORTRAIT_OUTPUT_DIR=/workspace/data/outputs
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip python3-venv git git-lfs ffmpeg libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m pip install --no-cache-dir --upgrade pip && \
    python3 -m pip install --no-cache-dir \
      torch==2.3.0 torchvision==0.18.0 torchaudio==2.3.0 \
      --index-url https://download.pytorch.org/whl/cu121

RUN git clone --depth 1 https://github.com/KwaiVGI/LivePortrait.git /opt/LivePortrait && \
    python3 -m pip install --no-cache-dir -r /opt/LivePortrait/requirements.txt

COPY requirements.txt .
RUN python3 -m pip install --no-cache-dir -r requirements.txt

COPY . .
RUN chmod +x /app/start.sh

EXPOSE 8000
VOLUME ["/workspace"]
CMD ["/app/start.sh"]
