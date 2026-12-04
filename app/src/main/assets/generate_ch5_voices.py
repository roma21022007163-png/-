#!/usr/bin/env python3
"""
Генератор бесплатной нейронной озвучки (edge-tts) для Главы V «След в тишине».
Сохраняет 26 MP3-файлов (ch5_*.mp3) в папку voices/.

Установка зависимости:
    pip install edge-tts

Запуск:
    python generate_ch5_voices.py
"""

import asyncio
import os
import sys

try:
    import edge_tts
except ImportError:
    print("Ошибка: библиотека edge-tts не установлена. Выполните: pip install edge-tts")
    sys.exit(1)


# Автоматический выбор папки назначения:
# если скрипт запущен из корня репозитория Android-проекта -> app/src/main/assets/voices
# если запущен внутри папки assets -> voices
if os.path.isdir(os.path.join("app", "src", "main", "assets")):
    OUT_DIR = os.path.join("app", "src", "main", "assets", "voices")
else:
    OUT_DIR = "voices"

# Бесплатные русские нейронные голоса Microsoft Edge TTS и параметры интонации
VOICE_PROFILES = {
    "АНДРЕЙ":            {"voice": "ru-RU-DmitryNeural",   "rate": "-4%",  "pitch": "-2Hz"},
    "ЕЛЕНА":             {"voice": "ru-RU-SvetlanaNeural", "rate": "+2%",  "pitch": "+2Hz"},
    "АЛИСА":             {"voice": "ru-RU-SvetlanaNeural", "rate": "+6%",  "pitch": "+12Hz"},
    "МАКСИМ":            {"voice": "ru-RU-DmitryNeural",   "rate": "-8%",  "pitch": "+4Hz"},
    "МАКСИМ (1986)":     {"voice": "ru-RU-DmitryNeural",   "rate": "-8%",  "pitch": "+4Hz"},
    "КАТЯ":              {"voice": "ru-RU-SvetlanaNeural", "rate": "+0%",  "pitch": "+4Hz"},
    "ЭХО КАТИ":          {"voice": "ru-RU-SvetlanaNeural", "rate": "-6%",  "pitch": "+2Hz"},
    "ПАВЕЛ":             {"voice": "ru-RU-DmitryNeural",   "rate": "-2%",  "pitch": "-6Hz"},
    "ЭХО ПАВЛА":         {"voice": "ru-RU-DmitryNeural",   "rate": "-6%",  "pitch": "-8Hz"},
    "ХРАНИТЕЛЬ ТЕНИ":    {"voice": "ru-RU-DmitryNeural",   "rate": "-14%", "pitch": "-16Hz"},
    "ХРАНИТЕЛЬ (ШЁПОТ)": {"voice": "ru-RU-DmitryNeural",   "rate": "-16%", "pitch": "-18Hz"},
    "РАССКАЗЧИК":        {"voice": "ru-RU-DmitryNeural",   "rate": "-6%",  "pitch": "-4Hz"},
}

LINES = [
    ('ch5_intro_elena.mp3', 'ЕЛЕНА', 'Андрей, стены рушатся! Держи Алису в свете — не отходи далеко!'),
    ('ch5_corridor_katya_yes.mp3', 'ЭХО КАТИ', 'Ты вернулся за мной тогда... Я помогу тебе на Причале.'),
    ('ch5_corridor_katya_no.mp3', 'ЭХО КАТИ', 'Ты просто прошёл мимо... В темноте здесь никого нет.'),
    ('ch5_corridor_pavel.mp3', 'ЭХО ПАВЛА', '1986-й никуда не делся, Андрей. Он ждёт тебя у прожектора.'),
    ('ch5_corridor_ch4.mp3', 'РАССКАЗЧИК', 'Твоё прошлое и настоящее сшиты одной нитью. Обратной дороги больше нет.'),
    ('ch5_act2_start.mp3', 'ЕЛЕНА', 'Мы останемся в Круге Тишины. Включи прожектор Причала-4 — используй сдвиг в 1986-й, но не оставайся там надолго!'),
    ('ch5_katya_hatch.mp3', 'КАТЯ', 'Сюда! Я открыла боковой люк в 1986-м — проскочишь мимо обвала!'),
    ('ch5_pavel_help.mp3', 'ПАВЕЛ', 'Я держу главный щиток! Пятнадцать секунд чистого света — беги к прожектору!'),
    ('ch5_pavel_sabotage.mp3', 'ПАВЕЛ', 'Ты думал, я помогу тебе после всего? Слушай щёлканье рубильника в темноте!'),
    ('ch5_ambush.mp3', 'АНДРЕЙ', 'Нет! Прожектор... Алиса, беги!!'),
    ('ch5_alice_wake.mp3', 'АЛИСА', 'Папа?.. Папа, не уходи! Я пролезу под досками, я тебя вытащу!'),
    ('ch5_alice_save.mp3', 'АЛИСА', 'Отпусти моего папу!!'),
    ('ch5_maxim_1.mp3', 'МАКСИМ (1986)', 'Снег с дождём... Помнишь, Андрей? Тогда на Причале-4 было так же тихо.'),
    ('ch5_maxim_2.mp3', 'МАКСИМ (1986)', 'Ты не столкнул меня. Ты испугался — и не протянул руку. А потом сорок лет прятался в тишине.'),
    ('ch5_maxim_clues.mp3', 'МАКСИМ (1986)', 'Ты собрал правду по крупицам. Значит, больше не врёшь ни себе, ни Алисе.'),
    ('ch5_boss_start.mp3', 'ХРАНИТЕЛЬ ТЕНИ', 'Посмотри на меня, Андрей. Я — всё, что ты пытался забыть!'),
    ('ch5_alice_left.mp3', 'АЛИСА', 'Папа, он слева у воды! Вспышка готова!'),
    ('ch5_alice_right.mp3', 'АЛИСА', 'Папа, справа у свай! Лови его в свет!'),
    ('ch5_boss_p2.mp3', 'АНДРЕЙ', 'Каждый раз, когда я жгу его... больно мне самому. Это часть меня.'),
    ('ch5_boss_choice.mp3', 'МАКСИМ', 'Если сожжёшь его — ярость останется в тебе навсегда. Или погаси фонарь... и шагни ко мне в темноту.'),
    ('ch5_redeem_step.mp3', 'АНДРЕЙ', 'Прости меня, Максим. Я больше не убегаю.'),
    ('ch5_fury_burn.mp3', 'АНДРЕЙ', 'Исчезни! Я сам закрою эту дверь!'),
    ('ch5_epilogue_true.mp3', 'АЛИСА', 'Папа, смотри — рассвет! Пойдём домой.'),
    ('ch5_epilogue_bitter.mp3', 'ЕЛЕНА', 'Андрей! Мост рушится! Держись за мою руку — нет!!'),
    ('ch5_epilogue_fury.mp3', 'ХРАНИТЕЛЬ (ШЁПОТ)', 'Ты выжил... но я теперь внутри тебя.'),
    ('ch5_epilogue_loop.mp3', 'РАССКАЗЧИК', 'Тишина снова сомкнулась. Причал-4 ждёт тебя с самого начала...'),
]


async def generate_one(filename: str, speaker: str, text: str) -> None:
    profile = VOICE_PROFILES.get(speaker, VOICE_PROFILES["РАССКАЗЧИК"])
    out_path = os.path.join(OUT_DIR, filename)
    communicate = edge_tts.Communicate(
        text=text,
        voice=profile["voice"],
        rate=profile["rate"],
        pitch=profile["pitch"],
    )
    await communicate.save(out_path)
    print(f"[OK] {out_path} ({speaker})")


async def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"Генерация {len(LINES)} реплик Главы V в папку: {OUT_DIR}")
    for filename, speaker, text in LINES:
        await generate_one(filename, speaker, text)
    print("Готово! Все 26 MP3-файлов Главы V сгенерированы.")


if __name__ == "__main__":
    asyncio.run(main())
