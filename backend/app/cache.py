import asyncio
import os
from collections.abc import Awaitable, Callable
from pathlib import Path

_in_progress: dict[Path, asyncio.Task[bytes]] = {}


async def cached(path: Path, generate: Callable[[], Awaitable[bytes]]) -> bytes:
    if path.exists():
        return path.read_bytes()
    task = _in_progress.get(path)
    if task is None:
        task = asyncio.create_task(_generate(path, generate))
        _in_progress[path] = task
        task.add_done_callback(lambda _: _in_progress.pop(path, None))
    # Shielded so one listener disconnecting does not cancel it for the others.
    return await asyncio.shield(task)


async def _generate(path: Path, generate: Callable[[], Awaitable[bytes]]) -> bytes:
    data = await generate()
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(".part")
    partial.write_bytes(data)
    os.replace(partial, path)
    return data
