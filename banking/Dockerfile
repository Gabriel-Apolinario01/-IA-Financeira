FROM python:3.12-slim
WORKDIR /srv
COPY banking/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --system finpilot
COPY banking /srv/banking
USER finpilot
CMD ["uvicorn","banking.service:app","--host","0.0.0.0","--port","8000","--no-access-log"]
