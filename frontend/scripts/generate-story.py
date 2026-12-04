"""Regenera los atlas WebP de bienvenida; requiere ffmpeg en PATH."""
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
source = root / 'media/welcome-source.mp4'
for name, width, height in [('desktop', 960, 540), ('tablet', 576, 768), ('mobile', 360, 640)]:
    target = root / f'public/frames/{name}-v2'
    target.mkdir(parents=True, exist_ok=True)
    filters = f'fps=96/10.041667,scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},tile=3x2:nb_frames=6'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(source), '-vf', filters, '-frames:v', '16', '-c:v', 'libwebp', '-quality', '72', '-compression_level', '5', str(target / 'sheet-%02d.webp')], check=True)
