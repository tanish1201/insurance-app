# One image recipe for every Python service: docker build --build-arg SERVICE=<folder>
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1
COPY services/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Per-service extras (only ai-service sets it). fastembed's model is fetched at build time, not on first request.
ARG EXTRA_PIP=""
RUN if [ -n "$EXTRA_PIP" ]; then pip install --no-cache-dir $EXTRA_PIP  && python -c "from fastembed import TextEmbedding; TextEmbedding('BAAI/bge-small-en-v1.5', cache_dir='/models')"; fi
COPY common ./common
ARG SERVICE
COPY services/${SERVICE}/ ./
CMD uvicorn main:app --host 0.0.0.0 --port ${PORT}
