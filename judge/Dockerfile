FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt install_runtime.py ./
RUN pip install --no-cache-dir -r requirements.txt && python install_runtime.py
COPY server.py managed.py native_client.py providers.py ./
USER 10001:10001
EXPOSE 8090
CMD ["python", "-u", "server.py"]
