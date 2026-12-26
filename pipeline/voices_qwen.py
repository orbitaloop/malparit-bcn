"""Spanish, French, English, Italian and German lines acted by Qwen3-TTS VoiceDesign (Apache 2.0), which plays a character described in words. It does not speak Catalan: Piper reads that, see voices.py.
Runs in its own Python with mlx-audio (Apple silicon): QWEN_PYTHON=/path/python. Called by voices.py with a list of jobs; also holds the characters."""
import hashlib, json, sys
MODEL = "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit"; LN = dict(es="spanish", fr="french", en="english", de="german", it="italian")
NAT = dict(es="Spanish", fr="French", en="British", de="German", it="Italian")
MEN = ["{n} man in his forties, hoarse gravelly smoker's voice, explosive rage, barking the words", "young {n} man, nasal voice that cracks into a high squeak of outrage", "pompous {n} gentleman, deep theatrical baritone, completely scandalised, rolling every word like on a stage",
       "hysterical {n} man, high-pitched and melodic, huge swings of intonation, losing his temper", "tipsy {n} man, loud sing-song voice, dragging the vowels", "big {n} tough guy, very deep growl that suddenly explodes into a yell", "whiny {n} man, on the edge of tears, wailing the last word", "sarcastic {n} man, sneering voice that ends in a roar"]
WOMEN = ["{n} woman in her thirties, piercing voice, furious, screaming the last word with a very long vowel", "posh {n} lady, very high theatrical voice, choking with indignation", "{n} market seller, powerful raspy voice that carries across the square, mocking and loud", "young {n} woman, sarcastic, voice climbing into a shriek",
         "{n} woman with a deep husky voice, slow contempt and then an explosion of rage", "hysterical {n} woman, very fast, voice breaking on every stressed word", "{n} opera singer type, enormous dramatic voice with vibrato, outraged", "exasperated {n} mother, shouting as if at a naughty boy, huge swings of intonation"]
OLDM = ["{n} grandfather, eighty years old, cracked trembling voice, shaking his walking stick, outraged", "very old grumpy {n} man, toothless, wheezing, hoarse, furious", "old {n} colonel, rusty commanding voice that breaks into a squeak"]
OLDW = ["{n} grandmother, eighty years old, shrill trembling cracked voice, absolutely outraged", "tiny old {n} lady, sweet frail voice that turns into a terrifying scream", "old {n} concierge, raspy smoker's voice, furious and gossipy, very loud"]
RIDER = "young {n} man, bright cheeky slightly nasal tenor voice"
MOOD = {"shout": ["Shouting in the street at a careless cyclist, wildly exaggerated and comic like in a cartoon, but every word stays clear.", "Shouting in the street, comic and exaggerated, clear diction.", "Annoyed, speaking loudly, very clear and slow diction."],
        "talk": ["Speaking to a cyclist in the street, expressive and comic, clear diction.", "Expressive, clear diction.", "Clear and slow diction."]}
def character(l, take, h):
    if l["kind"].startswith("player"): return RIDER
    L = dict(m=MEN, f=WOMEN, om=OLDM, of=OLDW)[take]
    return "police officer, " + L[0 if take == "m" else 4] if l["kind"].startswith("police") else L[h % len(L)]
def instruct(who, lang, style, calm): return who.format(n=NAT[lang])[0].upper() + who.format(n=NAT[lang])[1:] + ". " + MOOD[style][calm]
def name(text, lang, ins, seed): return hashlib.md5(json.dumps([MODEL, text, lang, ins, seed], ensure_ascii=False).encode()).hexdigest()[:16] + ".wav"
if __name__ == "__main__":  # voices_qwen.py jobs.json folder: [[text, lang, instruct, seed], ...]
    import time, wave, numpy as np, mlx.core as mx; from pathlib import Path; from mlx_audio.tts.utils import load_model
    J, out, t0 = json.load(open(sys.argv[1])), Path(sys.argv[2]), time.time(); M = load_model(MODEL)
    for i, (text, lang, ins, seed) in enumerate(J):
        mx.random.seed(seed); a = np.concatenate([np.array(r.audio) for r in M.generate(text=text, instruct=ins, lang_code=LN[lang], max_tokens=int(24 + 2.2 * len(text)), verbose=False)]); f = out / name(text, lang, ins, seed)
        with wave.open(str(f) + ".tmp", "wb") as w: w.setparams((1, 2, 24000, 0, "NONE", "")); w.writeframes((np.clip(a, -1, 1) * 32767).astype("<i2").tobytes())
        Path(str(f) + ".tmp").rename(f)
        if i % 40 == 39: print(f"  qwen {i + 1}/{len(J)}, {time.time() - t0:.0f} s", flush=True)
