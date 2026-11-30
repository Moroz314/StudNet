import aiobotocore
from aiobotocore.session import get_session
from botocore.config import Config
from typing import Optional, BinaryIO, Dict, Any, Tuple
import asyncio
from contextlib import asynccontextmanager
import json
import logging
from dotenv import load_dotenv
import os

load_dotenv()
logger = logging.getLogger(__name__)


def _get_s3_config(use_public_endpoint: bool = False) -> Dict[str, Any]:
    internal_url = (os.getenv('S3_URL') or 'http://minio:9000').rstrip('/')
    public_url = (os.getenv('S3_PUBLIC_URL') or '').rstrip('/')
    endpoint = public_url if (use_public_endpoint and public_url) else internal_url
    return {
        'endpoint_url': endpoint,
        'aws_access_key_id': os.getenv('AWS_ACCESS_KEY') or 'minioadmin',
        'aws_secret_access_key': os.getenv('AWS_SECRET_KEY') or 'minioadmin',
        'region_name': 'us-east-1',
        'config': Config(signature_version='s3v4', s3={'addressing_style': 'path'}),
    }


s3_config = _get_s3_config(use_public_endpoint=False)


class S3Service:
    def __init__(self, bucket_name: str):
        self.bucket_name = bucket_name
        self.session = get_session()
        self.endpoint_url = _get_s3_config(False)['endpoint_url']

    @asynccontextmanager
    async def get_client(self, use_public_endpoint: bool = False):
        cfg = _get_s3_config(use_public_endpoint=use_public_endpoint)
        async with self.session.create_client('s3', **cfg) as client:
            yield client

    async def set_public_read_policy(self) -> None:
        """Set anonymous read policy on MinIO bucket so browser media loads cleanly."""
        policy = {
            "Version": "2012-10-17",
            "Statement": [
                {
                    "Effect": "Allow",
                    "Principal": {"AWS": ["*"]},
                    "Action": ["s3:GetObject"],
                    "Resource": [f"arn:aws:s3:::{self.bucket_name}/*"],
                }
            ],
        }
        try:
            async with self.get_client() as client:
                await client.put_bucket_policy(
                    Bucket=self.bucket_name,
                    Policy=json.dumps(policy),
                )
        except Exception as exc:
            logger.debug("Could not set bucket policy for %s: %s", self.bucket_name, exc)

    async def create_bucket_if_not_exists(self) -> bool:
        """Создание bucket если он не существует"""
        try:
            async with self.get_client() as client:
                try:
                    await client.head_bucket(Bucket=self.bucket_name)
                    logger.info(f"Bucket already exists: {self.bucket_name}")
                    return True
                except client.exceptions.ClientError as e:
                    error_code = e.response['Error']['Code']
                    if error_code == '404' or error_code == 'NoSuchBucket':
                        await client.create_bucket(Bucket=self.bucket_name)
                        logger.info(f"Bucket created: {self.bucket_name}")
                        return True
                    else:
                        logger.error(f"Error checking bucket {self.bucket_name}: {str(e)}")
                        return False
        except Exception as e:
            logger.error(f"Error creating bucket {self.bucket_name}: {str(e)}")
            return False

    async def upload_fileobj(
            self,
            file_obj: BinaryIO,
            s3_key: str,
            content_type: Optional[str] = None,
            metadata: Optional[Dict[str, str]] = None,
            public: bool = False
    ) -> str:
        """Загрузка файлового объекта в S3 без блокировки event loop"""
        if not content_type:
            content_type = 'application/octet-stream'

        content = await asyncio.to_thread(file_obj.read)

        put_kwargs: Dict[str, Any] = {
            "Bucket": self.bucket_name,
            "Key": s3_key,
            "Body": content,
            "ContentType": content_type,
            "Metadata": {str(k): str(v) for k, v in (metadata or {}).items()},
        }

        async with self.get_client() as client:
            await client.put_object(**put_kwargs)

        logger.info(f"File object uploaded to S3: {s3_key}")
        return s3_key

    async def get_object_bytes(self, s3_key: str) -> Tuple[bytes, str]:
        """Скачать объект из S3 (для прокси-стриминга через backend)"""
        async with self.get_client() as client:
            resp = await client.get_object(Bucket=self.bucket_name, Key=s3_key)
            async with resp['Body'] as stream:
                data = await stream.read()
            content_type = resp.get('ContentType', 'application/octet-stream')
            return data, content_type

    async def delete_file(self, s3_key: str) -> bool:
        """Удаление файла из S3"""
        try:
            async with self.get_client() as client:
                await client.delete_object(
                    Bucket=self.bucket_name,
                    Key=s3_key
                )
            logger.info(f"File deleted from S3: {s3_key}")
            return True
        except Exception as e:
            logger.error(f"Error deleting file from S3: {s3_key}, error: {str(e)}")
            return False

    async def generate_presigned_url(
            self,
            s3_key: str,
            expires_in: int = 3600,
            response_content_disposition: Optional[str] = None,
            response_content_type: Optional[str] = None
    ) -> str:
        """Генерация предварительно подписанного URL, подписанного сразу под S3_PUBLIC_URL (чтобы SigV4 совпадал с Host браузера)"""
        params = {
            'Bucket': self.bucket_name,
            'Key': s3_key
        }

        if response_content_disposition:
            params['ResponseContentDisposition'] = response_content_disposition

        if response_content_type:
            params['ResponseContentType'] = response_content_type

        # Signing is purely local HMAC computation — using S3_PUBLIC_URL ensures Host header matches!
        async with self.get_client(use_public_endpoint=True) as client:
            url = await client.generate_presigned_url(
                'get_object',
                Params=params,
                ExpiresIn=expires_in
            )

        return url

    async def get_file_url(self, s3_key: str, use_presigned: bool = False) -> str:
        """Получение URL файла"""
        if use_presigned:
            return await self.generate_presigned_url(s3_key)
        public_origin = (os.getenv('S3_PUBLIC_URL') or self.endpoint_url).rstrip('/')
        return f"{public_origin}/{self.bucket_name}/{s3_key}"


async def create_s3_buckets():
    """Создание необходимых bucket'ов при запуске приложения"""
    buckets_to_create = [
        os.getenv('S3_AVATARS_BUCKET', 'avatars'),
        os.getenv('S3_PROJECT_FILES_BUCKET', 'project-files'),
        os.getenv('S3_MEDIA_BUCKET', "media-bucket"),
        os.getenv('S3_ANNOUNCEMENT_BUCKET', 'announcement-bucket')
    ]

    logger.info("Creating S3 buckets...")

    created_buckets = []
    for bucket_name in buckets_to_create:
        if bucket_name:
            s3_service = S3Service(bucket_name)
            success = await s3_service.create_bucket_if_not_exists()
            if success:
                await s3_service.set_public_read_policy()
                created_buckets.append(bucket_name)
                logger.info(f"Successfully ensured bucket exists: {bucket_name}")
            else:
                logger.error(f"Failed to create bucket: {bucket_name}")

    logger.info(f"Bucket creation completed. Created/verified: {created_buckets}")
    return created_buckets
