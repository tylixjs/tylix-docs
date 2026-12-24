```bash
# Files in a bucket: S3, R2, MinIO, Spaces
STORAGE_DRIVER=s3
S3_BUCKET=acme-uploads

# Every request as one trace: page, API, statements, jobs
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318

# Reads that may be a moment behind go to the replicas
DATABASE_REPLICA_HOSTS=db2,db3

# Ten jobs at the same time
QUEUE_CONCURRENCY=10
```
