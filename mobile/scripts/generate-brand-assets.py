from pathlib import Path

from PIL import Image, ImageChops


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ANDROID_RES = ROOT / "android" / "app" / "src" / "main" / "res"
SOURCE = ASSETS / "alsell-logo-source.jpeg"


def load_mark():
    source = Image.open(SOURCE).convert("RGB")
    bbox = ImageChops.difference(source, Image.new("RGB", source.size, "white")).getbbox()
    if bbox is None:
        raise ValueError("Logo source contains no visible artwork")
    left, top, right, bottom = bbox
    pad = max(8, round(max(right - left, bottom - top) * 0.025))
    left, top = max(0, left - pad), max(0, top - pad)
    right, bottom = min(source.width, right + pad), min(source.height, bottom + pad)
    source = source.crop((left, top, right, bottom))

    pixels = []
    for red, green, blue in source.get_flattened_data():
        white_level = min(red, green, blue)
        if white_level >= 250:
            alpha = 0
        elif white_level <= 230:
            alpha = 255
        else:
            alpha = round((250 - white_level) * 255 / 20)
        pixels.append((red, green, blue, alpha))
    result = Image.new("RGBA", source.size)
    result.putdata(pixels)
    return result


def fit(mark, size, fraction):
    max_width = round(size * fraction)
    max_height = round(size * fraction)
    scale = min(max_width / mark.width, max_height / mark.height)
    dimensions = (round(mark.width * scale), round(mark.height * scale))
    return mark.resize(dimensions, Image.Resampling.LANCZOS)


def centered(mark, size, fraction, background=(0, 0, 0, 0)):
    canvas = Image.new("RGBA", (size, size), background)
    artwork = fit(mark, size, fraction)
    canvas.paste(artwork, ((size - artwork.width) // 2, (size - artwork.height) // 2), artwork.getchannel("A"))
    return canvas


def save_asset_images(mark):
    white = (255, 255, 255, 255)
    icon = centered(mark, 1024, 0.86, white)
    icon.save(ASSETS / "icon.png")

    centered(mark, 1024, 0.64).save(ASSETS / "android-icon-foreground.png")
    centered(mark, 1024, 0.64, white).save(ASSETS / "android-icon-background.png")

    monochrome = centered(mark, 1024, 0.64)
    monochrome.putdata([(255, 255, 255, alpha) for _, _, _, alpha in monochrome.get_flattened_data()])
    monochrome.save(ASSETS / "android-icon-monochrome.png")

    centered(mark, 512, 0.82).save(ASSETS / "splash-icon.png")
    centered(mark, 128, 0.84, white).save(ASSETS / "favicon.png")


def save_native_images(mark):
    white = (255, 255, 255, 255)
    splash_sizes = {
        "drawable-mdpi": 288,
        "drawable-hdpi": 432,
        "drawable-xhdpi": 576,
        "drawable-xxhdpi": 864,
        "drawable-xxxhdpi": 1152,
    }
    for folder, size in splash_sizes.items():
        centered(mark, size, 0.82).save(ANDROID_RES / folder / "splashscreen_logo.png")

    density_sizes = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }
    for folder, (legacy_size, adaptive_size) in density_sizes.items():
        base = ANDROID_RES / folder
        centered(mark, legacy_size, 0.86, white).save(base / "ic_launcher.webp", format="WEBP", lossless=True)
        centered(mark, legacy_size, 0.86, white).save(base / "ic_launcher_round.webp", format="WEBP", lossless=True)
        centered(mark, adaptive_size, 0.64).save(base / "ic_launcher_foreground.webp", format="WEBP", lossless=True)
        centered(mark, adaptive_size, 1.0, white).save(base / "ic_launcher_background.webp", format="WEBP", lossless=True)

        monochrome = centered(mark, adaptive_size, 0.64)
        monochrome.putdata([(255, 255, 255, alpha) for _, _, _, alpha in monochrome.get_flattened_data()])
        monochrome.save(base / "ic_launcher_monochrome.webp", format="WEBP", lossless=True)


def main():
    if not SOURCE.exists():
        raise FileNotFoundError(f"Place the AlSell logo source at {SOURCE}")
    mark = load_mark()
    save_asset_images(mark)
    save_native_images(mark)
    print("Updated Expo and Android launcher/splash image assets from the supplied logo.")


if __name__ == "__main__":
    main()
