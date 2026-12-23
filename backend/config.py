import asyncpg
import os
from dotenv import load_dotenv

load_dotenv()

class DB:
    def __init__(self):
        self.pool = None
        self.db_url = os.getenv("DATABASE_URL")
        # asyncpg requires a plain postgresql:// DSN
        if self.db_url:
            # Strip SQLAlchemy dialect suffixes like +psycopg2
            self.db_url = self.db_url.replace("postgresql+psycopg2://", "postgresql://", 1)
            # Normalize postgres:// to postgresql://
            if self.db_url.startswith("postgres://"):
                self.db_url = self.db_url.replace("postgres://", "postgresql://", 1)

    async def connect(self):
        if not self.pool:
            self.pool = await asyncpg.create_pool(self.db_url)

    async def query(self, sql, *args):
        await self.connect()
        async with self.pool.acquire() as conn:
            records = await conn.fetch(sql, *args)
            return [dict(r) for r in records]

    async def query_row(self, sql, *args):
        await self.connect()
        async with self.pool.acquire() as conn:
            record = await conn.fetchrow(sql, *args)
            return dict(record) if record else None

    async def execute(self, sql, *args):
        await self.connect()
        async with self.pool.acquire() as conn:
            return await conn.execute(sql, *args)

db = DB()
