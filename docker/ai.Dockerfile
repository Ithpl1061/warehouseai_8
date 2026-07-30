FROM python:3.11-slim
WORKDIR /app

# ffmpeg is required for OpenCV's FFMPEG backend to read RTSP from the NVR;
# zbar is required by pyzbar; libgl for headless opencv rendering deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg libzbar0 libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY ai-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ai-service/ .
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
