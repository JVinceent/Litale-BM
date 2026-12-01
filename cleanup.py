# Turn a generated coloring page into pure black lines on white. Needs Pillow. No API calls.
# Usage: python cleanup.py <image> [--threshold 100] [--hollow 13]
# Pixels darker than the threshold become black, all others white.
# --hollow N empties solid black areas N pixels wide or more, leaving their outline.
#   Lines thinner than N stay as they are.
# Saves <image name>.clean-t<threshold>[-h<N>].png beside the original. Nothing is overwritten.
import argparse
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter


def clean(image, threshold, hollow=0):
    page = image.convert('L').point(lambda p: 0 if p < threshold else 255)
    if hollow:
        # Still black after this filter = the whole N x N neighbourhood is black,
        # so the pixel is inside a solid area, not on a line. Turn those white.
        inside = page.filter(ImageFilter.MaxFilter(hollow))
        page = ImageChops.lighter(page, ImageChops.invert(inside))
    return page


def main():
    parser = argparse.ArgumentParser(description='Turn a coloring page into black lines on white.')
    parser.add_argument('image', type=Path)
    parser.add_argument('--threshold', type=int, default=100,
                        help='1-255. Higher turns more areas black (default: 100).')
    parser.add_argument('--hollow', type=int, default=0,
                        help='Odd number from 3: empty solid black areas this wide (default: off).')
    args = parser.parse_args()
    if not 1 <= args.threshold <= 255:
        parser.error('--threshold must be from 1 to 255')
    if args.hollow and (args.hollow < 3 or args.hollow % 2 == 0):
        parser.error('--hollow must be an odd number from 3')
    suffix = f'-h{args.hollow}' if args.hollow else ''
    out = args.image.with_name(f'{args.image.stem}.clean-t{args.threshold}{suffix}.png')
    try:
        with Image.open(args.image) as image:
            result = clean(image, args.threshold, args.hollow)
        with open(out, 'xb') as file:  # 'x' refuses to overwrite
            result.save(file, 'PNG')
    except OSError as error:
        parser.exit(1, f'{error}\n')
    print(f'saved {out}')


if __name__ == '__main__':
    main()
