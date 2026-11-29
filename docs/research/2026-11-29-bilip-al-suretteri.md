# «Біліп ал» суреттері: Gemini-ге нұсқаулар

«Біліп ал» карточкасы ертегідегі нақты затты, жануарды немесе тұрмысты көрсетеді. Барлығы 37 карточка.

## Қалай жасау керек

1. Төмендегі кестеден бір жолды алыңыз. «Gemini-ге жазатын мәтін» бағанындағы мәтінді көшіріп, соңына **ортақ стильді** қосып, Gemini-ге жіберіңіз.
2. Дайын суретті мына папкаға **кестедегі атымен** сақтаңыз:
   `C:\Users\admin\Desktop\Новая папка\public\know\`
   Мысалы: `kz-ayaz-bi-1.jpg`. `.png` немесе `.webp` форматы да жарайды.
3. Барлық суретті салып болған соң, мына команданы іске қосыңыз:
   `npm run import -- --accept-all`
   Импорт суреттерді атына қарап өзі табады. Excel-ге ештеңе жазудың керегі жоқ. Карточкада «ЖИ салған сурет» деген жазу шығады.

**Бір суретті қайта қолдануға болады.** Кейбір тақырыптар бірнеше рет қайталанады: ақ ләйлек 3 рет, сұңқар 2 рет, тоқпақ 2 рет, қымыз 2 рет, жылан 2 рет. Ондай суретті бір рет салып, файлды көшіріп, екінші атпен сақтай салыңыз.

## Ортақ стиль (әр мәтіннің соңына қосыңыз)

```
Style: realistic natural-history watercolor illustration, like a page from a children's encyclopedia. Accurate proportions and real colors of the animal or object, soft warm light, light paper texture, simple plain background, horizontal 4:3, no text, no letters, no frame.
```

Сурет **дәл әрі шынайы** болуы керек, себебі бала одан нақты дерек біледі. Мысалы, ләйлектің тұмсығы мен аяғы қызыл, қарлығаштың құйрығы айыр болуы керек.

**Тексеру тізімі:**
- Жануардың түсі мен пішіні шындыққа сай ма?
- Киіз үй, киім және ыдыс сол халыққа сай ма?
- Суретте жазу бар ма? Жазу болмауы керек.
- Аяқ-қол саны дұрыс па?

## 37 сурет

| Файл аты | Ертегі | Gemini-ге жазатын мәтін |
|---|---|---|
| kz-ur-toqpaq-1 | Ұр, Тоқпақ! | A traditional Kazakh wooden club (toqpaq): a short, thick hand-carved wooden mallet, lying on a felt rug. |
| kz-ur-toqpaq-2 | Ұр, Тоқпақ! | A greylag goose standing on the grassy bank of a steppe river. |
| kz-tazsha-bala-1 | Тазша бала | Kumis (fermented mare's milk) poured into a wooden bowl (tostaghan), next to a leather saba bag inside a Kazakh yurt. |
| kz-tazsha-bala-2 | Тазша бала | A common quail sitting in dry steppe grass, its nest on the ground. |
| kz-ayaz-bi-1 | Аяз би | A white felt Kazakh yurt (ak boz ui) on a green summer steppe, wooden door with ornament. |
| kz-ayaz-bi-2 | Аяз би | A herd of Kazakh horses grazing on the open steppe, mountains far away. |
| kz-qarlygash-1 | Қарлығаштың құйрығы | A barn swallow in flight, clearly showing its long forked tail, near a mud nest under a roof. |
| kz-qarlygash-2 | Қарлығаштың құйрығы | A harmless grass snake on the ground, flicking its forked tongue, close-up. |
| kz-altyn-saqa-1 | Алтын сақа | A herd of horses on the Kazakh steppe with a young foal (tai) beside its mother. |
| kz-altyn-saqa-2 | Алтын сақа | A barn swallow sitting on its mud nest under the wooden roof of a village house in spring. |
| uz-ur-tuqmoq-1 | Ұр, тоқпақ! (өзбек) | A white stork with red beak and red legs standing at the edge of a pond. |
| uz-ur-tuqmoq-2 | Ұр, тоқпақ! (өзбек) | A short hand-carved wooden club (mallet) lying on an Uzbek wooden bench (supa). |
| uz-laylak-tulki-1 | Ләйлек пен түлкі | A white stork with red beak and red legs walking in a field, hunting for frogs. |
| uz-laylak-tulki-2 | Ләйлек пен түлкі | A red fox standing in grass, full body, bushy tail. |
| uz-oltin-tarvuz-1 | Алтын қарбыз | A whole striped watermelon and a cut slice with red flesh and black seeds, on a wooden table. |
| uz-oltin-tarvuz-2 | Алтын қарбыз | A white stork standing in its big nest on top of a tall pole above Uzbek flat-roofed houses. |
| uz-hunarli-yigit-1 | Шебер жігіт | Wooden chess pieces on an old chessboard, a carved Uzbek pattern on the table edge. |
| uz-hunarli-yigit-2 | Шебер жігіт | An old round stone well in an Uzbek courtyard with a wooden bucket on a rope. |
| uz-kiyik-kadi-1 | Киік пен Кәді | A saiga antelope on the dry steppe, showing its long drooping nose. |
| tt-altyn-balyk-1 | Алтын балық | Two oxen pulling a wooden cart on a village road near a Russian-style Tatar village. |
| tt-altyn-kanatly-kosh-1 | Алтын қанатты құс | Kumis (fermented mare's milk) in a wooden bowl and a wooden jug, on a table with an embroidered Tatar towel. |
| tt-altyn-kanatly-kosh-2 | Алтын қанатты құс | An iron horseshoe next to a horse's hoof, close-up, in an old village smithy. |
| tt-bayansylu-1 | Баянсұлу | The inside of a felt yurt: wooden lattice walls, roof poles, the round shangyraq at the top, carpets. |
| tt-bayansylu-2 | Баянсұлу | A flock of sheep grazing on the Kazakh steppe with a shepherd far away. |
| tt-och-bulak-1 | Үш сыйлық | A wild apple tree with red apples in the mountain foothills near Almaty. |
| tt-och-bulak-2 | Үш сыйлық | A grass snake swimming in calm water, head above the surface. |
| tt-ugi-kyz-1 | Үгей қыз | An old wooden bucket full of water standing next to a village well. |
| tt-ugi-kyz-2 | Үгей қыз | A small wooden Tatar village bathhouse (munsha) with smoke from its chimney, birch trees around. |
| kg-akyl-bakyt-baylyk-1 | Ақыл, бақыт, байлық | A golden wheat field in summer with mountains in the distance. |
| kg-akyl-bakyt-baylyk-2 | Ақыл, бақыт, байлық | An old camel caravan with loaded Bactrian camels walking across the steppe. |
| kg-akyldy-kelin-1 | Ақылды келін | A saker falcon sitting on a falconer's leather glove. |
| kg-akyldy-kelin-2 | Ақылды келін | A sturdy Kyrgyz mountain horse standing on a high mountain pasture. |
| kg-chynybek-1 | Шыңбек | A saker falcon perched on a rock in the mountains, side view. |
| kg-uch-bir-tuugan-1 | Үш ағайын | A pomegranate fruit, one whole and one cut open showing red seeds. |
| kg-uch-bir-tuugan-2 | Үш ағайын | A Kyrgyz yurt with a red and white felt pattern on a mountain pasture (jailoo). |
| kg-umduu-karyya-1 | Ақылды қария | An evergreen juniper tree (archa) growing on a rocky mountain slope in winter. |
| kg-umduu-karyya-2 | Ақылды қария | A mixed herd of horses, sheep and cows grazing on a steppe pasture. |
