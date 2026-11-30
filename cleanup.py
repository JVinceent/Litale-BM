# Turn a generated coloring page into pure black lines on white. Needs Pillow. No API calls.
# Usage: python cleanup.py <image> [--threshold 100]
# Pixels darker than the threshold become black, all others white.
# Saves <image name>.clean-t<threshold>.png beside the original. Nothing is overwritten.
import argparse
from pathlib import Path

from PIL import Image


def clean(image, threshold):
    return image.convert('L').point(lambda p: 0 if p < threshold else 255)


def main():
    parser = argparse.ArgumentParser(description='Turn a coloring page into black lines on white.')
    parser.add_argument('image', type=Path)
    parser.add_argument('--threshold', type=int, default=100,
                        help='1-255. Higher turns more areas black (default: 100).')
    args = parser.parse_args()
    if not 1 <= args.threshold <= 255:
        parser.error('--threshold must be from 1 to 255')
    out = args.image.with_name(f'{args.image.stem}.clean-t{args.threshold}.png')
    try:
        with Image.open(args.image) as image:
            result = clean(image, args.threshold)
        with open(out, 'xb') as file:  # 'x' refuses to overwrite
            result.save(file, 'PNG')
    except OSError as error:
        parser.exit(1, f'{error}\n')
    print(f'saved {out}')


if __name__ == '__main__':
    main()
