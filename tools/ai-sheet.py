"""Contact sheet of lab pictures: ai-sheet.py out.jpg cols width a.png b.png ..."""
import sys
from PIL import Image
o, c, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); I = [Image.open(f).convert('RGB') for f in sys.argv[4:]]; I = [i.resize((w, round(i.height * w / i.width)), Image.LANCZOS) for i in I]; h = I[0].height
S = Image.new('RGB', (c * w, -(-len(I) // c) * h)); [S.paste(i, (k % c * w, k // c * h)) for k, i in enumerate(I)]; S.save(o, quality=88)
