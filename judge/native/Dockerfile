FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-seccomp openjdk-21-jdk-headless g++ \
    && rm -rf /var/lib/apt/lists/*
COPY runner.py /opt/runner.py
# Only the supervisor listens on the private socket. It drops privileges before exec.
USER 0:10001
ENTRYPOINT ["/usr/bin/python3", "-I", "-B", "-u", "/opt/runner.py"]
