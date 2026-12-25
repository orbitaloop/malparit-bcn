"""Atlas layout in pixels (2048x2048): name -> x, y, w, h. The drawing is in atlas.py"""
S = 2048
R = {
 # glyph strip for number plates: 10 digits + 20 consonants, 64x112 each (row 0)
 'glyphs': (0, 0, 1920, 112), 'eu': (1920, 0, 64, 112),
 # led destination rows, 16 rows of 512x40 (drawn white on black, coloured by the shader)
 'led': (0, 128, 512, 640),
 # bike decals
 'bici': (512, 128, 512, 192), 'bicicirc': (512, 320, 192, 192), 'flipa': (704, 320, 320, 96), 'flipav': (704, 416, 320, 96), 'fixie': (512, 512, 512, 80), 'ebike': (512, 592, 512, 88), 'cargo': (512, 680, 512, 88),
 # city liveries
 'taxi': (1024, 128, 256, 256), 'taxiroof': (1024, 384, 512, 112), 'taxinum': (1280, 128, 256, 64), 'guardia': (1024, 496, 1024, 128), 'gub092': (1280, 192, 256, 96), 'gubshield': (1280, 288, 96, 96),
 'busop': (1536, 128, 512, 128), 'busclean': (1536, 256, 512, 128), 'buseye': (1536, 384, 512, 112),
 'van1': (0, 768, 1024, 384), 'van2': (1024, 768, 1024, 384), 'truck1': (0, 1152, 1024, 512), 'truck2': (1024, 1152, 1024, 512), 'neteja': (1024, 624, 1024, 144), 'butano': (0, 1664, 1024, 256), 'moped': (1024, 1664, 512, 160), 'pizza': (1536, 1664, 512, 256), 'badges': (0, 1920, 1024, 128), 'crate': (1024, 1824, 512, 224), 'busad': (1536, 1920, 512, 128),
}
def uvrect(n, pad=1): x, y, w, h = R[n]; return ((x + pad) / S, (y + pad) / S, (x + w - pad) / S, (y + h - pad) / S)
