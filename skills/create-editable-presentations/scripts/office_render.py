"""Coordinate conversions when the office command drives a single desktop app."""
from contextlib import contextmanager
import os
import re
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time


@contextmanager
def render_slot(serial, deadline):
    if not serial:
        yield
        return
    import fcntl
    root = Path.home() / '.cache' / 'editable-presentation-studio'
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (root / 'render.lock').open('a') as lock:
        while True:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= deadline:
                    raise TimeoutError('[render.queue_timeout] attempts=0 Office is busy.')
                time.sleep(.05)
        yield


def stop_conversion(process):
    if os.name == 'posix':
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    elif process.poll() is None:
        process.kill()
    process.wait()


def convert(program, dest, fmt, *files, budget=180):
    """Give late writes from a timed-out Apple event their own disposable directory."""
    serial = sys.platform == 'darwin' or (os.name == 'posix' and os.getenv('PPTX_RENDER_SERIAL') == '1')
    started = time.monotonic()
    deadline = started + budget
    with render_slot(serial, deadline):
        wait = round((time.monotonic() - started) * 1000)
        for attempt in range(1, 3):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError(f'[render.queue_timeout] attempts={attempt-1} Office is busy.')
            with tempfile.TemporaryDirectory(dir=dest) as temp:
                work = Path(temp).resolve()
                cmd = [program, '-env:UserInstallation=' + (work / 'profile').as_uri(), '--headless',
                       '--convert-to', fmt, '--outdir', str(work), *map(str, files)]
                with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                      start_new_session=os.name == 'posix') as process:
                    try:
                        stdout, stderr = process.communicate(timeout=remaining * .65 if serial and attempt == 1 else remaining)
                        timed_out = process.returncode and re.search(
                            rb'\(-1712\)|(?:AppleEvent|osascript)[^\n]*\s-1712\b', stderr+b'\n'+stdout, re.I)
                    except subprocess.TimeoutExpired:
                        timed_out = True
                    if timed_out:
                        stop_conversion(process)
                if timed_out:
                    if serial and attempt == 1:
                        continue
                    raise TimeoutError(f'[render.timeout] attempts={attempt} Office conversion timed out.')
                if process.returncode:
                    raise RuntimeError(f'[render.failed] attempts={attempt} Office exited with status {process.returncode}.')
                outputs = [work / f.with_suffix('.' + fmt).name for f in files]
                if not all(p.is_file() and p.stat().st_size for p in outputs):
                    raise RuntimeError(f'[render.missing] attempts={attempt} Conversion produced no output.')
                for output in outputs:
                    output.replace(dest / output.name)
                return dict(serial=serial, waitMs=wait, attempts=attempt)
