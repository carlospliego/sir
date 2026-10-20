# The salt-ledger book (book-e2e-long rerun 3) after chapter 2's gate, with chapter 3 exactly as it left
# its own gate: that gate upheld medium and low continuity breaks in it and fixed none (it blocked on high only).
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/characters.yaml' <<'SIR_BOOK_EOF'
# Characters. Facts here are checked against the manuscript; the bible-keeper adds to it after every chapter.
characters:
  - { id: ines, name: Ines Faria, aliases: [Ines], facts: { age: 41, eyes: grey, hair: dark with grey at the temples, job: hydrologist in Lisbon, born: 1958, away: "23 years, six visits, none lasting a night", arrives: "by bus in March 1999", recalled: "Lisbon department wants her back on the fifteenth", plan: "sign the sale before Easter, 4 April", experience: "eighteen years reading hydrological records; read the Lisbon archive report on the 1974 surge once at twenty-three", knows: "the ledger has the 9 November 1974 page torn out; holds the gate house key (in her coat, then a cloth shoulder bag); has told only Rui of the ledger, not of the stub or key", errands: "a pan to be signed over on Thursday, house to be emptied by the fifteenth" } }
  - { id: benedita, name: Benedita Faria, aliases: [Benedita, Dona Benedita, Avó], facts: { signed: "Salina Faria, 1950, on the ledger's first endpaper", handwriting: "upright and small; crossed sevens, long tail on the g", ledger-habit: "kept the ledger 1950-1999, put it away or laid a hand on it when Rui came in, called it the pan's memory", keeper: "not the gate keeper; kept a gate house key in a biscuit tin under the ledger", age: 84, relation: Ines's paternal grandmother, died: 21 February 1999, hair: white, death: "died in her bed in the morning, found by Lurdes bringing in the bread", lamp: "lit the kitchen lamp at dusk every night for forty years", husband: "Ines's grandfather, in a photograph in a ship's cap; cut the gatepost from ship timber", funeral: "Mass on a Wednesday, whole village attended", grave: "cemetery by the south wall, dug by Rui and others" } }
  - { id: leonor, name: Leonor Faria, aliases: [Leonor], facts: { relation: Ines's mother, drowned: 9 November 1974, age at death: 38, resemblance: Ines looks like her around the mouth } }
  - { id: rui, name: Rui Matos, aliases: [Rui], facts: { age: 47, eyes: brown, hair: black going grey, status: widower of Graça, job: marnoto (salt worker), ledger: "never held or saw inside the black book; says he worked her pan nine years", work: "worked Benedita's pan in her last years, paid in salt and soup, kept it going after her death", dress: "rubber boots and a cap", face: weathered brown } }
  - { id: graca, name: Graça Matos, aliases: [Graça], facts: { relation: Rui's late wife, died: 1996 } }
  - { id: aurelio, name: Father Aurelio Santos, aliases: [Father Aurelio, Padre Aurelio], facts: { age: 81, hair: white, priest of Alvor do Sal since 1961 }, exit: { chapter: 7, how: dies of heart failure } }
  - { id: duarte, name: Duarte Mendes, aliases: [Duarte, Senhor Duarte], facts: { age: 66, eyes: pale blue, hair: silver, job: salt merchant, role: churchwarden of the chapel } }
  - { id: clara, name: Clara Mendes, aliases: [Clara], facts: { age: 41, eyes: brown, hair: red-brown, relation: Duarte's daughter and Ines's childhood friend } }
  - { id: amadeu, name: Amadeu Pires, aliases: [Amadeu], facts: { age: 77, job: retired keeper of the Comporta Grande, gate-house: "held the gate house key while he kept the gate (per Rui)" } }
  - { id: lurdes, name: Dona Lurdes Cardoso, aliases: [Lurdes, Dona Lurdes], facts: { age: 72, relation: Benedita's neighbour, eyes: pale, hair: "white, held with two grips", home: "yellow door two down from the corner, three doors from Benedita's", watches: "has watched the marsh every evening from a chair at her window since the flood", key: "held Benedita's house key since the winter before last" } }
  - { id: figueira, name: Dr. Figueira, aliases: [the notary], facts: { job: notary in Faro } }
  - { id: nogueira, name: Senhor Nogueira, aliases: [Nogueira], facts: { job: agent for the buyer, Sal do Sul Lda } }
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/glossary.yaml' <<'SIR_BOOK_EOF'
# Invented terms and their forbidden misspellings; `allow` lists capitalised words the name check must not flag.
terms:
  - { term: salina, forbid: [saline pan] }
  - { term: comporta, forbid: [comporter] }
  - { term: marnoto, forbid: [marnotto] }
  - { term: flor de sal, forbid: [flower of salt] }
allow: [Alvor, Algarve, Lisbon, Faro, Portugal, Easter, Mass, Armazém, Nossa, Senhora, Luz, Comporta, Grande, Salina, Sal, Sul, Café, Sol, Dona, Senhor, Padre, Dr, Lda]
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/style.md' <<'SIR_BOOK_EOF'
# Book style

What this book adds to the author's style (`author/style.md`, which always applies). Every list under a **Banned** heading is checked mechanically.

## Voice
- Third person limited on Ines, past tense. Plain, concrete, sensory; short sentences.
- Weather, salt, water, lamps and tools carry the feeling. No character, in dialogue or narration, names their own feeling with a feeling word.
- 1974 enters only through accounts, documents and objects; no flashback scenes. The flood and the drowned are never shown.
- Portuguese kept for names and a few terms (salina, comporta, marnoto); no italics, no glosses.
- The last paragraph of each chapter shows Ines choosing an action or gives one concrete sensory object.

## Banned
- act of God, said in the narrator's voice (the village may say it)
- heart pounded
- a chill ran down
- little did she know
- the weight of
- tears streamed
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/threads.yaml' <<'SIR_BOOK_EOF'
# Setups and payoffs. planted/due/paid are chapter numbers; every thread must be paid by the end.
threads:
  - { id: t-sale, title: "Ines means to sign the sale and leave by Easter", planted: 1, due: 12, paid: null }
  - { id: t-lamp, title: "Benedita's lamp in the kitchen window", planted: 1, due: 12, paid: null }
  - { id: t-lurdes, title: "Dona Lurdes, the neighbour who saw the gate house light that night", planted: 1, due: 9, paid: null }
  - { id: t-stub, title: "The salt ledger with one page torn out", planted: 2, due: 10, paid: null }
  - { id: t-water-record, title: "The ledger's sluice levels do not fit a storm surge", planted: 2, due: 4, paid: null }
  - { id: t-gate-key, title: "The gate house key in Benedita's tin", planted: 2, due: 6, paid: null }
  - { id: t-duarte-offer, title: "Duarte offers to buy the pan himself, and quickly", planted: 3, due: 11, paid: null }
  - { id: t-meeting, title: "The village meeting before Easter on Duarte's plan to rebuild the old sluice", planted: 3, due: 12, paid: null }
  - { id: t-clara-key, title: "Clara's spare key to the chapel", planted: 3, due: 9, paid: null }
  - { id: t-amadeu, title: "Amadeu, the old gate keeper who will not talk", planted: 5, due: 9, paid: null }
  - { id: t-cut-hasp, title: "The cut padlock hasp tagged Nov 74 in the gate house", planted: 6, due: 10, paid: null }
  - { id: t-aurelio-words, title: "Father Aurelio's last words about where people leave what they can spare", planted: 7, due: 10, paid: null }
  - { id: t-box-seal, title: "The donation box is sealed and opened only by the council at Easter", planted: 7, due: 10, paid: null }
  - { id: t-leonor, title: "Ines has not visited her mother's name on the plaque", planted: 1, due: 11, paid: null }
  - { id: t-rui-lease, title: "Rui rents Duarte's storage and risks it by helping", planted: 4, due: 11, paid: null }
  - { id: t-lamp-oil, title: "Who filled the lamp with oil, and who set the three burnt matches in the sill?", planted: 1, due: 9, paid: null }
  - { id: t-benedita-death, title: "What did Lurdes see in Benedita's face that the notary did not?", planted: 1, due: 11, paid: null }
  - { id: t-calendar-cross, title: "Why did someone cross the twenty-first of February on Benedita's calendar?", planted: 1, due: 10, paid: null }
  - { id: t-lurdes-watch, title: "Who is Lurdes watching for from her window, and who is looking at the lamp?", planted: 1, due: 9, paid: null }
  - { id: t-nov10-entry, title: "Why does the 10 November 1974 entry read only 'Pan flooded', with no coins and a ruled line through the page?", planted: 2, due: 10, paid: null }
  - { id: t-rui-ledger, title: "What does Rui know about the ledger and the gate house, given he stilled and shortened his stroke when asked?", planted: 2, due: 11, paid: null }
  - { id: t-benedita-rule, title: "Why did Benedita let no one touch the ledger and call it the pan's memory?", planted: 2, due: 10, paid: null }
  - { id: t-sunday-margins, title: "The ledger's Sunday coin sums marked to the Luz", planted: 2, due: 10, paid: null }
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/timeline.yaml' <<'SIR_BOOK_EOF'
# Events in story order. `at` must sort as text (ISO dates or D001-style day counters). flashback: true for out-of-order telling.
events:
  - { id: e-ledger-begins, chapter: 2, at: "1950", event: "Benedita begins the salt ledger", flashback: true }
  - { id: e-ledger-3-nov, chapter: 2, at: "1974-11-03", event: "Last ledger Sunday entry before the gap: wind SW, rain by evening, 25$00 Luz", flashback: true }
  - { id: e-ledger-8-nov, chapter: 2, at: "1974-11-08", event: "Ledger entry for Friday: salt 90 kilos G, wind rising SW", flashback: true }
  - { id: e-comporta-grande, at: "1974-11-09", event: "The Comporta Grande is opened before the surge by Duarte Mendes; eleven people drown, among them Leonor Faria", flashback: true }
  - { id: e-page-torn, chapter: 2, at: "1974-11-09", event: "The ledger page for 9 November is torn out", flashback: true }
  - { id: e-ledger-10-nov, chapter: 2, at: "1974-11-10", event: "Sunday entry: sluice and salt dashes, Pan flooded, no Luz coins, ruled line across the page", flashback: true }
  - { id: e-benedita-dies, at: "1999-02-21", event: "Benedita Faria dies", flashback: true }
  - { id: e-ines-arrives, chapter: 1, at: "1999-03", event: "Ines arrives in Alvor do Sal by afternoon bus, takes the key from Lurdes and relights the lamp" }
  - { id: e-ines-finds-ledger, chapter: 2, at: "1999-03", event: "Next morning Ines finds the ledger and the gate house key in the dresser, shows the ledger to Rui and asks about the key" }
  - { id: e-village-meeting, at: "1999-04-03", event: "The village meeting at the hall" }
  - { id: e-easter, at: "1999-04-04", event: "Easter Sunday" }
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/world.yaml' <<'SIR_BOOK_EOF'
# Places, objects, institutions.
entries:
  - { id: alvor-do-sal, name: Alvor do Sal, kind: place, note: "fictional salt-marsh village on the Algarve coast" }
  - { id: salina-faria, name: the Faria salina, kind: place, note: "Benedita's salt pan, which Ines means to sell" }
  - { id: comporta-grande, name: the Comporta Grande, kind: place, note: "the main sluice gate between the sea channel and the village marsh" }
  - { id: casa-da-comporta, name: the gate house, kind: place, note: "small stone hut by the Comporta Grande where the keeper kept his tools; its key is in Benedita's tin (black hand-forged iron, hand-long, twine and buff luggage tag reading Comporta); in Ines's childhood padlocked with nailed shutters; Rui says the shutters are still nailed and nothing is in it" }
  - { id: capela-da-luz, name: the Chapel of Nossa Senhora da Luz, kind: place, note: "village chapel; its donation box is opened by the parish council at Easter" }
  - { id: casa-paroquial, name: the parish house, kind: place, note: "Father Aurelio's home beside the chapel" }
  - { id: armazem-mendes, name: the Mendes warehouse, kind: place, note: "Duarte's salt warehouse and office" }
  - { id: salao-da-junta, name: the village hall, kind: place, note: "where the village meeting is held" }
  - { id: cafe-sol, name: Café Sol, kind: place, note: "the village café" }
  - { id: casa-benedita, name: Benedita's house, kind: place, note: "faded-yellow house three doors from Lurdes's, fig tree on the side wall, kitchen window over the sink faces the marsh, yard with a pump that must be struck on the left; passage clock stopped at twenty to eight" }
  - { id: casa-lurdes, name: Lurdes's house, kind: place, note: "yellow door, loose front step, lemon oilcloth on the table, chair with flat cushion square to the window" }
  - { id: pan-fourth, name: Benedita's pan, kind: place, note: "fourth pan along the bank; gatepost of ship's timber leans east; clay bank freshly mended, channel gate oiled" }
  - { id: faro,name: Faro, kind: place, note: "town where the notary has his office" }
  - { id: ledger, name: the salt ledger, kind: object, note: "Benedita's tide-and-salt book, 1950 to 1999; one page missing from November 1974; black cloth cover gone grey, spine mended with brown tape, no title, size of a hymnal but thicker; found at the bottom of the dresser's right-hand drawer; columns: date, tide (hour, decimetres), Comporta (sluice opening and supply-channel level), weather, salt in kilos with F or G; a D marks every Sunday with a coin sum to the Luz in the margin; stub of the torn page between 8 and 10 November 1974; Ines carries it wrapped in a blue-striped tea towel in a cloth shoulder bag" }
  - { id: biscuit-tin, name: the biscuit tin, kind: object, note: "square Christmas tin, lid printed with a coach and four in red and gold; held buttons, a thimble, a grey ribbon on a card, a medal of the Virgin on a broken chain, and the gate house key; lay beneath the ledger in the dresser drawer" }
  - { id: dresser, name: the kitchen dresser, kind: object, note: "dark wood against the back kitchen wall, two doors below, open shelves above with white plates rimmed blue; right drawer sticks and held receipts, mended spectacles, a 1971 parish card for the Feast of the Luz, the ledger and the tin" }
  - { id: torn-page, name: the torn page, kind: object, note: "Benedita's entry for 9 November 1974, in her hand, naming Duarte" }
  - { id: lamp, name: Benedita's lamp, kind: object, note: "oil lamp she kept in the kitchen window every night; brass foot, green glass bowl, clear chimney; found with a finger of oil, wick turned down, three burnt matches in the sill; Ines relights it on her first night" }
  - { id: donation-box, name: the donation box, kind: object, note: "iron-bound wooden box in the chapel; its cloth lining hides the page" }
  - { id: memorial-plaque, name: the memorial plaque, kind: object, note: "stone plaque at the chapel with the names of the eleven who drowned" }
  - { id: sal-do-sul, name: Sal do Sul Lda, kind: institution, note: "the company that offers to buy the Faria salina" }
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/feedback'
cat > 'books/the-salt-ledger/feedback/.gitkeep' <<'SIR_BOOK_EOF'

SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/.gitkeep' <<'SIR_BOOK_EOF'

SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-01.md' <<'SIR_BOOK_EOF'
# Chapter 1: The lamp in the window

The bus left her at the edge of Alvor do Sal at ten past three on a March afternoon. It did not wait. The driver pulled the door shut, turned the wheel and went back the way he had come, and the noise of the engine thinned along the road until she could hear the marsh.

It had a sound. She had forgotten that. Water moved in the channels with a small, steady sucking, and under it the wind worked in the reeds. The air tasted of iron and cold salt. Ines Faria stood with her case at her feet and her coat buttoned to the neck, and looked at the village as if it were a survey map she had been asked to check.

White walls. Blue paint gone grey at the door frames. A dog asleep on the step of the café, its flank lifting. Beyond the roofs, flat and shining, the pans lay in their grids, each one a different shade of silver, and past them the long low line where the land gave up.

She was forty-one. She had been away twenty-three years, with six visits in that time, and none of the six had lasted a night.

She picked up the case. The road into the village ran past the chapel, and she had known it would. There was no other road.

The Chapel of Nossa Senhora da Luz stood on its little rise with its back to the sea. Whitewash, a bell in an open arch, a door the colour of dried blood. The churchyard wall was low. Someone had swept the path that morning; the marks of the broom were still in the dust. Beside the door, set into the wall at the height of a man's chest, was a slab of pale stone with lettering cut into it.

She knew where it was. She did not need to look to know. She fixed her eyes on the bell in its arch, and then on the gutter, and then on the far end of the wall where it met the lane, and she walked at the pace of a woman with an appointment. Her case knocked against her knee. A gull stood on the wall and watched her go by. When the chapel was behind her she kept her eyes ahead for twenty more steps, and only then let them drop to the road.

A woman was shaking a cloth from an upper window. She stopped. Ines raised a hand, and the woman, after a moment, raised hers, and the cloth hung down the wall and did not move.

---

The Faria salina lay at the far side of the village, where the lane turned to packed earth and then to a raised bank between two channels. Her grandmother's pan was the fourth along. Ines knew it by the gatepost, which her grandfather had cut from a ship's timber and which leaned a little to the east, as it always had.

The pan was alive. That was the first thing. She had thought of it for weeks as an asset, a lot, a figure on a sheet from the notary in Faro, and she had expected neglect: a skin of green, a broken wall, standing water gone sour. Instead the clay bed was smooth and dark and the brine lay over it in a sheet so thin the sky showed through. At the far corner a man was drawing a long wooden rake across the surface. He drew it toward him in one slow pull, lifted it, set it down, drew again. White crystals gathered ahead of the rake in a low drift.

She stood on the bank until he saw her. He did not startle. He finished the stroke, rested the rake against his shoulder and looked at her across the pan, a lean man in rubber boots and a cap, his face the brown of a field in August.

"You'll be the granddaughter," he said.

"Ines."

"Rui Matos." He wiped his palm on his trousers and then, seeing the width of the pan between them, did not offer it. "I work here. I worked with her. These last years."

"Nobody told me that."

"She would not have said." He looked down at the brine. "She paid me in salt, mostly. And in soup."

Ines looked at the pan. The brine had a faint pink at the edge where it met the wall. The channel gate at the head of it had been oiled; the iron shone. Someone had mended the bank with fresh clay, and not long ago.

"You kept it going," she said.

"The water doesn't stop because she did." He said it without weight, as a fact about tides. "It wants raking in this wind. The crust forms by afternoon and by evening it's good salt. If I leave it, I lose the day."

"Then I won't hold you."

He did not go back to work. He waited. She understood that he was waiting for her to say why she had come, and that he already knew, the way the whole village would already know, from the postmistress and the baker and whoever had seen the notary's letter come through the door.

"I came to sell it," she said. "There's a company. Sal do Sul. Their agent will come on Thursday with papers. I mean to sign before Easter, and be gone."

"Before Easter."

"The fourth of April is Easter. I'll have signed by then."

He turned the rake in his hands, once, so the teeth faced the sky. Water ran off them in a line.

"The pan is good," he said. "Whoever has it will have good salt. The first flower comes in May, if the weather's kind."

"I won't be here in May."

"No." He nodded slowly, as though she had given him a reading from a gauge. "Then it's good for whoever."

She could have said more. She had the sentences ready, the ones she had composed on the train: that she had a post in Lisbon and a flat and a department that wanted her back on the fifteenth; that she was not able to run a pan from three hundred kilometres away; that her grandmother had known it. She found she did not want to say them to a man standing in a pan her grandmother had walked.

"Is there a key to the house?" she said instead.

"Dona Lurdes has it. The yellow door, two down from the corner. She has been waiting since noon."

"Since noon."

"She is not a woman who rings."

Ines looked at the water once more. In the thin brine she could see her own shape, upside down, with the sky behind it. Then the rake dipped, and the shape broke into rings and the rings ran to the wall.

"Thank you," she said. "For the pan."

"It isn't mine to be thanked for." He bent, set the rake, drew it toward him. "Mind the step at Lurdes's. It's loose."

---

The step was loose. She stood on it a moment longer than she needed to, and knocked.

The door opened before the second knock. Dona Lurdes Cardoso was small and upright, in a dark cardigan buttoned wrong by one button, her hair white, held with two grips. She was seventy-two. Ines remembered her at fifty, carrying a basin of washing along the lane on one hip and shouting at somebody's goat. The shouting had gone out of her. What was left was a stillness, a way of looking that did not rush.

"You came on the three o'clock," Lurdes said.

"The bus was late."

"It is always late. I told your grandmother to write to you to take the Faro one. She said you would find your own way." She stepped back. "Come in. Don't stand in the door with that case, you'll be thought a salesman."

The front room was dim and smelled of boiled greens and polish. A clock ticked on the dresser. There was a table with an oilcloth printed with lemons, and on the table, by itself, a single iron key on a loop of red wool.

Lurdes did not pick it up at once. She stood with her hands folded in front of her cardigan and looked at the key as if it had been left there by a stranger.

"I kept it for her," she said. "She gave it to me the winter before last. For the doctor, for if she fell. She did not fall." A pause. "She went in her bed, in the morning. I found her when I took in the bread."

"I know. The notary wrote."

"The notary." Lurdes made a small flat sound with her tongue. "He did not see her face."

Ines said nothing. The clock went on.

Lurdes took up the key and held it out, and Ines took it. It was heavier than it looked. The wool was worn smooth where a thumb had rubbed it.

"The house is as she left it," Lurdes said. "I have not moved anything. I opened the windows on Monday to let it air and shut them again. There is bread, and an egg, and a can of oil by the stove. The pump in the yard sticks. You have to hit it on the left."

"Thank you."

"She lit the lamp every night."

Ines waited. Lurdes was looking at the window, which gave onto the lane and, beyond the lane, a slant of grey sky.

"The one in the kitchen. The oil lamp, with the green glass. Every night of her life that I knew, she lit it at dusk and set it in the window, and it burned till she went up. Forty years I have seen it from here, across the lane. When I woke in the night I could see it burning, if she had stayed up. In the last year she went to bed later." The folded hands tightened a little. "The first night after, there was no light there. I did not sleep."

"Why did she?" Ines said. "Light it. Was it for someone?"

Lurdes turned her head. She had pale eyes, the colour of rinsed glass, and for a moment they were quite steady on Ines's face, and Ines had the sense of being weighed against someone else.

"I have watched the marsh from my window since the flood," Lurdes said. "Every evening. From that chair." She nodded at a wooden chair set square to the glass, with a cushion worn flat. "I will tell you that, because you are her blood and you should know who is looking. I will not tell you more."

"More about what?"

"I said what I said." Lurdes crossed the room, opened the door, and stood beside it with her hand on the wood. It was not rudeness. It was the way one holds a door for a person leaving a sickroom. "Your grandmother is in the cemetery by the south wall. Rui will show you. He dug it, with the others. There was a Mass on Wednesday week. The whole village came."

"I'm sorry I wasn't there."

"You are here now." Lurdes looked at her another moment. "You look like Leonor. Around the mouth. I thought so at the bus, though I was only at the window."

The name went through Ines without a sound, like a stone through deep water. She held the key. She said, "I'll go and see the house."

"Yes. Go."

She went down the loose step. Behind her the door closed, not hard, and the latch dropped, and she had walked eleven paces along the lane before she knew she was counting them.

---

The house stood three doors on, yellow like Lurdes's, but the yellow had faded to the colour of old bone. A fig tree grew against the side wall, bare, its branches grey and bent. The key turned in the lock with a long dry complaint, and the door swung inward onto a passage that smelled of cold ash and clean linen and, under those, of her grandmother: lavender water, wool, the sweetness of dried figs.

She set down the case. She stood in the passage and let her eyes learn the dark.

Everything was in its place, and that was the difficulty. A coat on a peg, a stick beneath it. A pair of black shoes, side by side on a newspaper, the toes together. In the front room the shutters were closed, and the light came through them in bars and lay across the sofa and the glass-fronted cabinet and the photograph on the wall of a man in a ship's cap she had never met. The dust had not yet come. There was only the stillness of a place that had been told someone would return.

She opened the shutters one by one. The light came in flat and white. Dust turned in it, a few motes, slow.

The kitchen was at the back. A scrubbed table, two chairs, a range gone cold, a blue enamel pot. A calendar from a salt exporter in Faro hung on a nail, still turned to February. Someone had drawn a small cross against the twenty-first. Ines looked at the cross and did not touch the calendar.

The window over the sink faced the marsh. It was a square window of four panes, with a deep sill worn hollow in the middle, and in the hollow of the sill, as if it had grown there, stood the lamp.

It was smaller than she remembered. Brass at the foot, tarnished brown along the seams, a bowl of green glass the size of two fists, a chimney of clear glass with a thin curve of soot on the inside, and a wick turned down to a black stub. A box of matches lay beside it with the lid folded back. Three burnt matches rested in the sill's groove, laid neatly, like a row of small bones.

She picked up the lamp. It was heavier than she had thought, and cold, and slopped when she tilted it: oil, a finger's depth. Someone had filled it. Perhaps Lurdes. Perhaps her grandmother, on the last evening.

She set it down again.

She went out to the yard. It was a patch of beaten earth with a clothes line and a pump, and a lean-to with a roof of sheet tin. She struck the pump on the left, as she had been told, and the handle dropped with a groan, and after a long moment water came, brown at first and then clear and so cold it hurt her wrists. She washed her hands and face. She stood with her wet hands held out in front of her and looked at the marsh over the yard wall.

From here she could see all of it. The pans, silver going to pewter as the light lowered. The channels like cuts in slate. Far out, a line of darker water that was the sea channel, and across it, a squat grey shape at the end of its causeway that was the Comporta Grande. She read it as she would have read any structure on a site visit: the width of the sill, the height of the wall, the seaward face. Concrete, post-war. Sound enough. She made herself look for a full minute, as she would have at work. Then she dried her hands on her coat and went in.

She found bread in the larder, hard at the edges, and ate some at the kitchen table without taking off her coat. There was an egg, as promised, and she did not cook it. She found a blanket in the chest at the foot of her grandmother's bed, and a pillow that smelled of lavender, and she carried both down to the sofa, because she could not think of lying in that bed. The clock in the passage had stopped at twenty to eight. She did not know which twenty to eight.

By the time she had done these things, the light in the kitchen had gone from white to the colour of weak tea. The marsh outside had lost its edges. The sky above the sea turned a dull orange along its lowest rim and then a bruised violet, and the first lights came on in the village, one, then three, then a scatter, yellow in the windows along the lane. She could see Lurdes's, three doors down. A figure sat there, square to the glass, in the chair with the flat cushion.

Ines stood at the sink and watched the glass go dark.

In the window her own face appeared, faint, grey-eyed, the hair at her temples showing pale. Behind her face the kitchen. Before it, the marsh, and nothing on the marsh to say it was there.

She did not need the lamp. There was a bulb in the ceiling, and she had already found the switch. She had meant to eat, sleep, open the notary's papers in the morning, and let the house be a place where she was a guest for a week.

But the sill was empty in the wrong way. The place in the hollow where the lamp belonged was occupied, and the thing that occupied it had not been lit.

She took up the matches. The box was light, nearly empty, a half-dozen left rattling against the cardboard. She lifted the chimney by its rim, thin glass, still faintly warm from the day's sun, and set it on the table. She turned the wick up with the brass wheel until a small, even edge of cotton stood clear of the holder. Her hands were steady. She noticed that they were steady, and was not sure why she had expected otherwise.

The first match broke. The second flared and died in the draught from the pump door she had left ajar. She shut the door with her hip. The third caught, and she held it a moment against the wick and watched the flame take the cotton, creep along the edge, lean, stand.

She lowered the chimney over it. The flame wavered and then drew itself tall and straight, and the soot on the glass caught the light in a thin brown arc, and the green bowl below it took the glow and held it like water.

She set the lamp in the hollow of the sill, where the brass foot fitted a ring worn pale in the wood. It sat as if it had never been moved.

Then she turned off the ceiling bulb.

The kitchen fell back into shadow, and the shadows were soft and moved a little with the flame. She stood a pace behind the lamp, as her grandmother must have stood. Outside, the marsh was a black plain with a few last streaks of metal on it. Out on the dark, very far, she thought she saw the squat shape of the gate house; then she was not sure.

Three doors down, the chair at the window did not move.

Ines did not move either. The lamp burned on the sill, steady, a small gold window in the dark side of the village, and she stayed where she was and let it be seen.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-02.md' <<'SIR_BOOK_EOF'
# Chapter 2: The ledger

Ines woke on the sofa with her coat still on and a line of grey light across her face. The shutters she had opened the evening before had let the dawn in early. Her neck ached. For a moment she did not know the ceiling.

Then she smelled lavender, and cold ash, and knew it.

The kitchen was colder than the front room. She stood at the sink and looked at the lamp. It had burned itself out in the night; the chimney was clouded on the inside, the wick a short black crust. A little oil still lay in the bowl, green in the morning light. Outside, the marsh had a skin of mist on it, and the pans showed through in patches, flat and pale, like paper laid on water.

At Lurdes's window the chair was empty.

She lit the range with newspaper and a few sticks from the lean-to, and when the blue enamel pot began to tick against the heat she found tea in a tin, old tea, and made it anyway. She drank it standing. The notary's envelope lay in her case, where it had lain since Faro. She took it out and put it on the table and did not open it. First the house. A person who sold a house should know what was in it.

She began with the dresser.

It stood against the back wall of the kitchen, dark wood, two doors below and open shelves above, and it had stood there all her childhood. The plates on the shelves were the same plates, white with a blue rim. Behind the left door she found table linen and a bag of clothes pegs. Behind the right was a drawer that stuck.

She worked it with both hands until it came out all at once and nearly into her lap.

Receipts, bound with a rubber band that broke when she touched it. A pair of spectacles with one arm mended with thread. A card from the parish for the Feast of the Luz, 1971. And beneath those, lying flat at the bottom, as if it had been put there to hold the others down, a book.

It was the size of a hymnal, but thicker. The cover was black cloth gone grey at the corners, and the spine had been mended with brown tape more than once, the newest layers laid over the old. No title. On the first endpaper, in pencil, in a hand she knew at once, was written: *Salina Faria.* And under it a date, 1950.

Ines sat down on the floor with her back against the dresser.

Her grandmother's hand was upright and small. The letters stood in their lines like posts in a bank. She had seen that hand on birthday cards, and once on a note left under a plate that said only, *Eat.* She had not seen it in a column.

The book was ruled in columns, and each page was ruled the same. The date at the left. Then the tide, high and low, the hour and a figure in decimetres. Then a column headed *Comporta*, and she looked at that for a while before she understood it was the sluice: a number for the opening of the gate at the sea channel, and beside it a number for the water standing in the pan's own supply channel. Then the weather, in a word. Then, at the far right, the salt. A figure in kilos, sometimes in tens of kilos. A letter, F or G, the fine flower or the coarse grey.

She turned pages. Spring tides and neaps. The marsh breathing in and out across forty-nine years, and her grandmother standing at the edge of it with a pencil, writing the breath down.

Ines had spent eighteen years reading records like this, and she knew how rare they were. Most people who kept a book of water gave it up when it stopped paying. This one had gone on through droughts and wet winters, through the year the sea channel silted and the year it was dredged.

On the third page, the fourth, the tenth, she noticed something at the end of a line.

It was Sunday. The date said so; her grandmother had put a small D in the margin beside every Sunday. The tide and the sluice and the weather were entered as on any day. In the salt column, in the season, stood a figure like any other; the pans did not rest on Sunday, whatever the old woman did. And then, beyond the last ruled line, in the margin, there was a small sum.

5$00 — Luz.

She turned to the next Sunday. 5$00 — Luz. The next. 5$00 — Luz. In the early years it was five escudos; then ten; then twenty-five. The money changed as money does. The Sunday line did not. Wet or dry, spring tide or neap, in the year of the drought and the year she must have had a cough, every Sunday ended with a few coins and the name of the chapel.

It was a collection, she supposed. Every household put something in the box on Sunday. But she ran her finger down the margin, one year, then another, and not one Sunday was missed. Not in 1953, not in 1961, not in the winter her grandfather's ship went down. It was not a habit. It was a rule.

She did not know what the rule was for. She noted that she did not know.

The pot ticked on the range. She got up off the floor, her knees stiff, and carried the book to the table. She sat and began to read from the beginning, for the pattern.

The pattern was clean. That was what struck her first. The tides in the book were true tides; she could have laid a Lisbon almanac beside them and found them agree to the quarter-hour. The sluice figures rose and fell with them in the right order, the gate opening on the ebb to let the pans drain and closing on the flood to keep the sea out.

She turned forward through the sixties. Her grandfather's name stopped appearing in the margins. The handwriting did not change. She turned through the early seventies, and the handwriting did not change, and at the end of October 1974 she turned a page and slowed.

The entry for Sunday the third of November was there. Tide, sluice, weather: wind SW, rain by evening. And in the margin the small sum, 25$00 — Luz, and the D.

The next line would be Monday the fourth. Ines saw that it was not. The next line was Sunday the tenth of November.

She looked at the gap for what felt like a long while.

She turned back. She did it carefully, with the flat of her hand. The entries for the first week of November ran down the left-hand page as they should, the fourth, the fifth, the sixth, the seventh, the eighth. Then the left-hand page ended, and she turned to the right, and the right-hand page began with the tenth.

Between them, down the inner margin, ran a stub.

It was narrow, not wider than a finger. It had not been cut. A cut would have left an edge as clean as a ruled line. This was torn with force: the stub was ragged, a little fibrous, and one corner had pulled free of the thread and curled. At the top of the stub, caught in the fibres, was the tail of a letter, the lower end of a stroke. She could not tell what letter.

The page for the ninth of November was gone.

She sat very still. Along the lane a dog barked once. None of it reached her.

Back at the table she read the entries on either side, line by line, with her finger under each.

The eighth, a Friday. Wind rising from the south-west. Sluice open on the ebb, closed on the flood, as it ought. Salt: 90 kilos, G. The hand was upright and small and exactly her grandmother's, with the same seven, crossed in the middle, the same long tail on the *g*.

The tenth. The hand was the same. The same seven, the same tail. She read the line three times. *Sluice*, and then a dash where a figure should have been. *Salt*, and another dash. *Pan flooded.* Two words. Beside the date, the *D*, and in the margin, where the small sum should have been, nothing at all. For the first time in twenty-four years the Sunday had ended with no coins and no Luz.

And beneath that, ruled out in the old woman's pencil, a thin horizontal line across the full width of the page, as if she had meant to close the day and then closed more than the day.

Ines put down her finger.

The pages before the gap were her grandmother's. The pages after were her grandmother's. Nobody else had written in this book; nobody else had written the figures in the margin, in the tidy posts of that hand. So it was not someone who came after, filling a space. It was not someone who had forged a week. It was the woman herself who had written the eighth and the tenth, and who had gone, or been taken, to the ninth with a hand that tore.

She said aloud, to the kitchen, "What did you put there?"

The range ticked.

She knew the date. She had known it before she turned the page, in the way a person knows the place on her own body where an old break is. The ninth of November, 1974, had a name in the village, and the name was the one the priest used from the pulpit and the old women used at the market, and she had stopped hearing it years ago, as she had stopped hearing most things said in this place. It was in the stone slab in the chapel wall. It was in a column in an archive in Lisbon, with a figure for the surge height and a figure for the dead, and she had read that column once, at twenty-three, and then closed the folder.

The tide was in her. That was the trouble with her trade. She could not read a date in November without the water coming up behind it. On the ninth of November, 1974, the tide table said high water a little before ten at night, a spring tide, the moon new. A surge on top of that, from the south-west. Everyone agreed on the surge. It was in the report, which gave the height of it to the centimetre.

And her grandmother's ledger would have had the sluice. Hour by hour, if she had written it, for the Comporta column ran to the quarter-hour on bad nights. The levels in the supply channel would have been there. A person could lay them beside the report and see.

Whoever had torn the page had known that.

Ines closed her eyes and opened them. It was a thought, not a fact. She put the thought away on a high shelf, where she kept thoughts that had not yet earned a bench.

The drawer still stood open on the floor where she had left it. She had lifted out the book and not looked beneath, and now she knelt and ran her hand along the bare boards where it had lain. Her fingers found the edge of something cold and rounded, pushed to the back.

A tin. She brought it out in both hands. It was a biscuit tin, square, the lid printed with a coach and four in faded red and gold, a Christmas tin from a decade she did not know. It had lain under the ledger all these years, the book on top of it like a lid on a lid. It was heavier than biscuits. It rattled when she tilted it.

She put it on the table next to the ledger, and the two sat there side by side, black cloth and painted tin. Then she lifted the lid.

There were no biscuits. Buttons, loose, in a heap. A thimble. A ribbon, grey with age, wound on a card. A medal of the Virgin on a broken chain. Under the buttons, her hand found iron, and she drew it out.

A key. It was as long as her hand and as thick as her thumb at the bow, black, hand-forged, the shaft pitted with rust at the end and bright at the bit where a thousand turnings had worn it clean. A loop of twine was knotted through the bow, and on the twine hung a luggage tag of buff card, soft as cloth with handling.

On the tag was one word in her grandmother's upright hand, in pencil gone silver.

Comporta.

She held the tag close. No date. No other word. The pencil had been pressed hard enough to dent the card.

There was only one comporta in Alvor do Sal that a person would write like that, without a name after it, as one writes *home*. There was the great gate, which had a wheel and a chain and no key. But beside it stood the stone hut where the keeper kept his tools. The gate house. As a child she had been forbidden to go near it and had gone anyway, and found the padlock closed and the shutters nailed.

She weighed the key in her palm. It was cold, and the cold did not leave it.

Her grandmother had not been the keeper. The keeper had been Amadeu Pires. She could not think why Benedita Faria would hold the key to a gate house that was not hers. She could not think why she would keep it in a biscuit tin with buttons, at the bottom of a drawer that stuck, under the book no one touched.

Unless she had meant that no one should look.

She laid the key on the table beside the book. The ledger and the key lay a hand's breadth apart, and she looked from one to the other.
She had come to sell. There was a pan to be signed over on Thursday, and a house to be emptied by the fifteenth, and Lisbon.

She took the notary's envelope from where she had put it and put it away again, unopened, in her case.

---

By nine the mist had burned off the marsh and the pans lay open in the sun. Ines went along the bank with the ledger under her arm, wrapped in a tea towel because she did not know what else to wrap it in. The key she had put in the pocket of her coat. She felt it against her hip with every step, a small hard weight, the way one feels a stone in a shoe.

Rui was at the fourth pan, down on the clay with a long-handled rake, drawing the first thin sheet of water across the crystallising bed. He wore the rubber boots and the cap. He did not look up as she came. He finished the stroke, and the one after it, and laid the rake on the bank, and then he straightened and looked at her, and at the tea towel.

"You slept," he said.

"A little."

"The lamp was lit. I saw it from the bank at dusk." He said it flatly, like a report on the weather. He did not ask her why. "Coffee? I have it in the hut. It's bad."

"No. Thank you." She stood on the bank above him with the bundle held against her ribs. The wind had a little salt in it and it lifted the edge of the cloth. She said, "I found my grandmother's ledger. In the dresser."

Rui looked at the towel. Something in his face went still. It was the kind of stillness she had seen in the faces of men who work with water, who know a thing is dangerous only by how quiet it is.

"The black book," he said.

"You knew it."

"Everyone knew it. She had it on the table every evening." He wiped his hands down his trousers, slowly, one and then the other. "I worked her pan nine years. I never held it."

"Never?"

"She'd put it away when I came in. Or put her hand on it." He shook his head. "I brought her the weights and she wrote them down herself. If I reached across the table for the salt, she moved the book. Not hard. She'd just move it, like a plate. Nobody touched that book, Ines. Not me, not Graça, not the priest. Not Lurdes, and Lurdes has been in that kitchen every day of her life."

"Did she say why?"

"She said it was the pan's memory." He turned his cap a quarter on his head. "That is a thing she said. I didn't ask more."

Ines looked down at the white bundle in her arms. The tea towel had a blue stripe. She said nothing of the stub. She said, "Did you ever see it with a page out?"

"I never saw inside it."

It was the truth, she thought. He did not look away as he said it, and he did not look at her too steadily either. A man who tells the truth has no need to hold his face. He stood in the clay with his hands hanging.

"Will you want it?" he said. "For the sale. The buyer will ask for the books."

"I'll keep it with me," she said.

"Yes." He nodded slowly. He picked the rake up from the bank. "She'd have wanted that. That it was with the family."

He did not ask what she had found. His eyes went once to her coat pocket, where the shape of the key showed, and came away. He bent to the rake and drew another stroke across the bed, long and even, and the water followed it. She watched the line of it advance.

"Rui."

"Yes."

"The gate house, by the Comporta Grande. Who has the key to it?"

The rake did not stop. But the stroke that followed was shorter than the one before. "Amadeu had it," he said. "When he kept the gate. After that I don't know. Nobody goes there now. The shutters are nailed." He drew the rake back. "It's an old hut, Ines. There's nothing in it."

"No," she said.

She stood a while longer while he worked. He did not look up again. When she turned to go the sun was on the side of her face, and the bundle lay against her ribs like something sleeping.

Back at the house she did not unwrap it. She went into her grandmother's room, the one whose bed she had not been able to lie in the night before, and set her case on the bed and opened it. From under the notary's envelope she took a plain cloth shoulder bag, folded flat. She shook it open. She laid the ledger in the bag, in its tea towel, and laid the key on top of the cloth with its tag turned up. She looked at the word one more time, and then she drew the strings tight.

It was not a decision to stay, she told herself. It was only luggage.

She carried the bag to the kitchen and hung it on the chair nearest the door, where she could not leave without passing it, and she took the lamp down from the sill and began to fill it for the evening.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger'
cat > 'books/the-salt-ledger/outline.yaml' <<'SIR_BOOK_EOF'
# Book outline (written by /sir-book:outline; task ids recorded by book.js set-tasks).
title: The Salt Ledger
target_words: 36000
acts:
  - n: 1
    title: The pan
    chapters:
      - 1
      - 2
      - 3
      - 4
  - n: 2
    title: The gate
    chapters:
      - 5
      - 6
      - 7
      - 8
  - n: 3
    title: The page
    chapters:
      - 9
      - 10
      - 11
      - 12
chapters:
  - n: 1
    title: The lamp in the window
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-sale
      - t-lamp
      - t-lurdes
      - t-leonor
      - t-lamp-oil
      - t-benedita-death
      - t-calendar-cross
      - t-lurdes-watch
    pays: []
    beats:
      - Ines arrives in Alvor do Sal on a March afternoon and walks past the chapel without looking at the memorial plaque.
      - At the Faria salina Rui Matos is raking Benedita's pan; Ines tells him she has come to sell it and sign by Easter.
      - Dona Lurdes, Benedita's neighbour, gives Ines the house key, says Benedita lit the kitchen lamp every night, and adds that she has watched the marsh from her own window since the flood and will say no more.
      - In the empty house Ines lights Benedita's lamp in the window, and the chapter ends on the lit window.
    task: CH-001
  - n: 2
    title: The ledger
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-stub
      - t-water-record
      - t-gate-key
      - t-sunday-margins
      - t-nov10-entry
      - t-rui-ledger
      - t-benedita-rule
    pays: []
    beats:
      - Ines finds Benedita's salt ledger in the kitchen dresser and reads its columns of tides, sluice levels and salt weights, and notices that every Sunday line ends with a small coin sum marked to the Luz.
      - She finds that the page for 9 November 1974 has been torn out, leaving a stub, and the entries before and after are in Benedita's hand.
      - In a biscuit tin with the ledger Ines finds an iron key tagged Comporta in Benedita's writing.
      - Rui, when asked, says Benedita let nobody touch the ledger; Ines puts the ledger and the key in her bag.
    task: CH-002
  - n: 3
    title: Mendes
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-duarte-offer
      - t-meeting
      - t-clara-key
    pays: []
    beats:
      - Ines meets Dr. Figueira the notary in Faro and Senhor Nogueira of Sal do Sul, who offers a price for the pan.
      - Back in Alvor, Duarte Mendes receives Ines at his warehouse, offers to buy the pan himself at a higher price, and presses her to sign this month.
      - Clara Mendes welcomes Ines at her father's house and shows the key to the chapel she keeps as sacristan's helper.
      - A notice on the café door announces the village meeting on Saturday 3 April on Duarte's plan to rebuild the old sluice; Ines reads it and copies the date into her notebook.
    task: CH-003
  - n: 4
    title: The water record
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-rui-lease
    pays:
      - t-water-record
    beats:
      - Ines works the pan beside Rui through a morning, learning the rake, and Rui tells her he rents his storage from Duarte Mendes.
      - At the kitchen table Ines reconstructs the November 1974 water record from the ledger's levels in the weeks around the gap.
      - Her calculation shows the inner channel rose hours before the sea tide peaked, which a storm surge from the sea cannot do.
      - Ines telephones Dr. Figueira and postpones the signing by one week, and writes in her notebook that someone opened the gate.
    task: CH-004
  - n: 5
    title: What the priest says
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-amadeu
    pays: []
    beats:
      - Ines visits Father Aurelio at the parish house; he is frail and tells her the flood was God's will.
      - At the chapel she reads ten of the eleven names on the memorial plaque and stops before Leonor Faria's, which she does not look at.
      - Ines finds Amadeu Pires mending a net by the Comporta Grande; he was the gate keeper, and he walks away when she asks about 1974.
      - At supper at the Mendes house Duarte toasts the memory of the dead, and Ines watches his hands.
    task: CH-005
  - n: 6
    title: The gate house
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-cut-hasp
    pays:
      - t-gate-key
    beats:
      - Ines and Rui open the gate house with Benedita's key and find the winch greased and the gate's old chain lock cut.
      - On a nail inside hangs a cut padlock hasp with a paper tag reading Nov 74 in Benedita's hand.
      - Rui says the lock was cut from inside the gate house by someone with a key, and he asks her not to show the hasp to anyone in the village.
      - Clara finds Ines at the pan, warns her to leave the past alone, and Ines tells her what she suspects; Clara leaves without a word.
    task: CH-006
  - n: 7
    title: Father Aurelio
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-aurelio-words
      - t-box-seal
    pays: []
    beats:
      - The sacristan sends for Ines at night because Father Aurelio asks for Benedita's granddaughter.
      - Aurelio tells Ines that her grandmother gave him what she could not keep, that he kept it where people leave what they can spare, and that the council opens that place only at Easter.
      - Father Aurelio dies in his chair at the parish house while Ines holds his hand; the sacristan lights a candle.
      - At dawn Ines sees Duarte Mendes arrive as churchwarden to take charge of the chapel keys, and she says nothing.
    task: CH-007
  - n: 8
    title: The funeral
    words:
      - 2600
      - 3400
    pov: ines
    plants: []
    pays: []
    beats:
      - At Father Aurelio's funeral Mass the village fills the chapel and Duarte speaks the eulogy.
      - Senhor Nogueira telephones with a higher offer and a deadline; Ines tells him the signing is postponed again.
      - "Rui tells Ines why he stays on the salina: Graça is buried in the village cemetery, and the pan is the one she carried water to every morning."
      - Ines walks to the chapel at dusk, finds it locked with a churchwarden's notice on the door that the chapel is closed until Easter, and decides to find who holds the key.
    task: CH-008
  - n: 9
    title: The keeper and the neighbour
    words:
      - 2600
      - 3400
    pov: ines
    plants: []
    pays:
      - t-lurdes
      - t-amadeu
      - t-clara-key
      - t-lurdes-watch
      - t-lamp-oil
    beats:
      - Ines takes the tagged hasp to Amadeu Pires at the Comporta Grande and asks whose lock it was; that night he comes to her kitchen and tells her that he and Benedita were at the gate at four in the morning and saw Duarte Mendes open it.
      - Ines asks Dona Lurdes what she saw on the night of 9 November 1974, and Lurdes answers that she saw the gate house light at four in the morning and heard Duarte's boat, and says she has watched from her window ever since to see whether anyone from the village would come to the gate house again.
      - Lurdes admits she filled Benedita's lamp with oil and struck the three matches on the sill the first night after the funeral, to keep the window from going dark.
      - Duarte visits Ines and raises his offer for the pan; Rui's lease is mentioned as a courtesy.
      - Ines tells Clara that Amadeu named her father and asks for the chapel key; Clara remembers aloud that her father came home at dawn that day with wet boots, refuses the key, and later Ines finds it under a lump of salt on the pan table.
    task: CH-009
  - n: 10
    title: The donation box
    words:
      - 2600
      - 3400
    pov: ines
    plants: []
    pays:
      - t-stub
      - t-cut-hasp
      - t-aurelio-words
      - t-box-seal
      - t-sunday-margins
      - t-calendar-cross
      - t-nov10-entry
      - t-benedita-rule
    beats:
      - At the kitchen table Ines sets the Sunday coin sums marked to the Luz in the ledger beside Father Aurelio's words and concludes that the place where people leave what they can spare is the chapel's donation box.
      - At night Ines unlocks the chapel with Clara's key, finds the donation box under a council seal of red wax, and breaks the seal.
      - Ines feels a stitched seam in the box's cloth lining and finds the torn ledger page sewn inside.
      - "She reads Benedita's entry for 9 November 1974: Duarte Mendes opened the Comporta Grande before the surge, saying it was to save his pans."
      - She matches the page to the cut hasp and to her water record, and closes the box, keeping the page.
      - Ines sees that the 21 February crossed on Benedita's kitchen calendar is the day Benedita meant to carry the page to the chapel box, and understands that the cross was Benedita's own.
      - Ines reads in Benedita's page why the ledger's entry for 10 November 1974 says only "Pan flooded" with no coins, and why Benedita let no one touch the ledger: it was the pan's memory and held the evidence against Duarte.
    task: CH-010
  - n: 11
    title: The offer
    words:
      - 2600
      - 3400
    pov: ines
    plants: []
    pays:
      - t-duarte-offer
      - t-rui-lease
      - t-leonor
      - t-benedita-death
      - t-rui-ledger
    beats:
      - Rui tells Ines what he knew about the ledger and the gate house all along, why he stilled and shortened his stroke when she first asked, and that he kept silent because of his lease.
      - Ines tells Rui she has found the page; that afternoon Duarte, who as churchwarden has found the council seal on the donation box broken, comes to the pan and offers three times the price of the pan, and the cancellation of Rui's lease debts, for the page.
      - Ines refuses, and Rui, whose lease is now at risk, copies the page at the cooperative office.
      - Clara goes to confront her father at his house, and comes back to tell Ines she will not stop her.
      - Ines goes to the plaque at the chapel, says her mother's name aloud, and decides to read the page at the meeting.
      - Dona Lurdes tells Ines what she saw in Benedita's face when she found her: that Benedita had died at peace, with the page already hidden and the lamp ready to be lit.
    task: CH-011
  - n: 12
    title: The meeting
    words:
      - 2600
      - 3400
    pov: ines
    plants: []
    pays:
      - t-sale
      - t-lamp
      - t-meeting
    beats:
      - At the village meeting on Saturday 3 April Ines reads the torn page aloud and names Duarte Mendes as the man who opened the gate to save his pans.
      - Amadeu and Dona Lurdes stand to confirm the hours; Duarte says nothing and leaves the hall.
      - That night, Easter Eve, Ines lights Benedita's lamp in the window.
      - On Easter morning Ines tells Dr. Figueira by telephone that she is not selling the salina, then rakes the first salt of the season beside Rui, the chapter ending on the raked salt.
    task: CH-012
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger'
cat > 'books/the-salt-ledger/spec.md' <<'SIR_BOOK_EOF'
---
title: "The Salt Ledger"
target_words: 36000
pov: third person limited (Ines Faria)
tense: past
genre: literary fiction
subgenre: literary mystery
comps: ["Small Things Like These, Claire Keegan", "Foster, Claire Keegan", "The Remains of the Day, Kazuo Ishiguro"]
audience: readers of quiet literary fiction and slow-burn mystery
personas: [margaret, sam]
series: null
series_order: null
---
# The Salt Ledger

> Written by the author. sir proposes changes; only the author edits this file.

## Premise
In March 1999 Ines Faria, 41, a hydrologist in Lisbon, returns to Alvor do Sal, a salt-marsh village on the Algarve coast, to sell the salt pan of her late grandmother Benedita. She means to sign the sale and leave by Easter. In Benedita's house she finds the salt ledger with one page torn out, and the hunt for that page leads her to the truth about the 1974 flood that drowned eleven people, her mother among them: the village has always called it an act of God, but the sluice gate was opened on purpose.

## Protagonist
Ines Faria, 41, hydrologist. She wants to sell the pan, sign by Easter and be gone. She needs to stop running from the place that took her mother, and to say aloud what the village will not. What starts her digging: the ledger's tide entries for the week of the flood are missing, and as a hydrologist she can see that the official account (a storm surge from the sea) does not fit the water record she can reconstruct from the pan's sluice levels. Curiosity turns into duty, and the Easter deadline slips as she stays to find the page. In her way: her own habit of leaving, a village that would rather not dig it up, and the people she has to name.

## The torn page
In 1974 Benedita, who kept the pan's ledger, wrote down that night what she had seen: Duarte Mendes opening the sluice gate before the surge, and his own words to her that it was to save his pans. When Duarte threatened her pan, she tore the page out and gave it to Father Aurelio, who could not bring himself to use it or destroy it, and hid it in the lining of the chapel's donation box. The page is in Benedita's handwriting, dated, and matches the sluice levels Ines reconstructs; Aurelio's last words in chapter 7 are what lead Ines to the box. The page is enough for the village because Benedita was respected and two living villagers can confirm the hours she wrote down. Father Aurelio dies in chapter 7 of natural causes (his heart), after telling Ines only part of what he knows.

## Opposition
Duarte Mendes, now the village's richest salt merchant, opened the sluice gate in 1974 to send the surge away from his own pans, and has built his standing on the silence since. Around him stands the village itself, which prefers "an act of God" to a culprit among its own. Father Aurelio, the old priest who knew, is bound by silence and guilt. Clara Mendes, Duarte's daughter and Ines's childhood friend, stands between loyalty to a father and to a friend. Rui, a widowed salt worker who helps Ines work the pan, is an ally, not a love interest.

## Setting
Alvor do Sal, a fictional salt-marsh village on the Algarve coast, Portugal; March to Easter 1999, with the flood of 1974 in memory. Salt pans, sluice gates, tidal channels, the chapel, the village meeting hall.

## Stakes
The truth about eleven deaths, and whether it is ever said. If Ines fails, she sells, leaves, and the village keeps its lie; she stays a woman who runs.

## Ending
Ines reads the torn page aloud at the village meeting and names Duarte Mendes. She decides to keep her grandmother's salt pan. Quiet and hopeful. Observable: after the village meeting there is no new revelation about who did what; Duarte answers without violence (silence, a refusal to speak, then leaving the hall); the last chapter has no raised voices and no physical confrontation, and ends on a concrete image of the pan being worked.

## Voice
Plain, concrete, sensory; short sentences, a long one only when feeling breaks through (no more than two sentences over 30 words per chapter). Weather, salt, water and objects carry the feeling; no character, in dialogue or in narration, uses a feeling word (grief, afraid, angry) for their own state. Portuguese names and salt-trade terms are given in English with the Portuguese kept for names and a few terms (salina, comporta), explained by context and never italicised or glossed; dialogue is spare and indirect. 1974 enters only through accounts, documents and objects in 1999, with no flashback scenes. Restrained, in the manner of Keegan's compression and Ishiguro's held-back feeling, with a mystery's clean forward pull. The last paragraph of each chapter shows Ines choosing an action or gives one concrete sensory object.

## Readers
Margaret (the book-club reader): prose she can read aloud, believable small change, an ending that trusts her, with no melodrama. Sam (the commute mystery reader): a question on page one, clues that pay off fairly, a place they can feel, chapters that end on a pull, and always clear who and where. The promise to both: a quiet book whose mystery is solved by Ines's work and not by coincidence. Observable: every clue that leads to the page is planted in an earlier chapter and found through an on-page action by Ines (a search, a question, an inference from the water record), never through an overheard or accidental event; in chapter 10 she finds the page by deducing where Aurelio's last words point.

## Themes
Grief and the duty the dead leave behind; small places that keep secrets out of kindness and out of fear; care as a daily act (working the pan).

## Structure
Twelve chapters of about 3,000 words in three acts (chapters 1–4, 5–8, 9–12).

## Must
- In chapter 2 Ines finds the salt ledger with one page torn out.
- The torn page turns up in chapter 10, inside the lining of the chapel's donation box.
- Father Aurelio dies in chapter 7.
- The reader learns that the 1974 flood was caused by the sluice gate being opened on purpose.
- Duarte Mendes is named as the man who opened it, to save his own salt pans.
- Ines reads the torn page aloud at the village meeting and names him, and decides to keep the salt pan.

## Never
- No supernatural explanation.
- No romance between Ines and Rui.
- Nobody who drowned in 1974 turns out to be alive.
- (The author's lines apply too: no sexual violence on or off the page; no harm to children shown on the page. The 1974 deaths are told in aftermath, not shown, with no children's deaths on the page.)
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/.gitkeep' <<'SIR_BOOK_EOF'

SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-01.md' <<'SIR_BOOK_EOF'
# Chapter 1 — The lamp in the window
POV: Ines Faria · When: a March afternoon (bus at ten past three) to dusk; Easter is 4 April · Where: Alvor do Sal (bus stop, Chapel of Nossa Senhora da Luz, the Faria salina, Lurdes's house, grandmother's house)

## What happens
- Ines, 41, away 23 years with six visits (none lasting a night), gets off the bus and walks past the chapel, deliberately not looking at a pale stone slab with lettering set in its wall.
- At her grandmother's pan (fourth along) she meets Rui Matos, who worked with her grandmother for years, paid in salt and soup, and has kept the pan going.
- Ines tells him she came to sell to Sal do Sul, whose agent comes Thursday with papers; she means to sign before Easter. Rui says the pan is good and the first flower comes in May.
- Dona Lurdes Cardoso (72) gives her the iron key on red wool. She says the grandmother died in her bed and Lurdes found her when taking in the bread. She says the grandmother lit a green-glass oil lamp in the kitchen window every night. Asked why, Lurdes says she has watched the marsh from her window since the flood, and will say no more. She says Ines looks like Leonor around the mouth.
- Ines enters the house, finds it unchanged, sees a February calendar with a cross on the 21st, and finds the lamp with oil in it and three burnt matches on the sill. She sees the Comporta Grande across the marsh and assesses it as post-war concrete.
- She eats bread, makes up the sofa, and at dusk lights the lamp and sets it in the window. Lurdes's chair at her window faces it.

## State at the end
- Ines: in her grandmother's kitchen, sleeping on the sofa, coat on, carrying the key. Knows Lurdes watches the marsh and will not explain. Plans to open the notary's papers in the morning; Lisbon department wants her back on the 15th.
- Rui: at the pan; Lurdes: at her window chair, unmoving.

## Threads
- planted: the lamp; Leonor; the slab at the chapel; the flood; the cross on 21 February; the Comporta Grande; the sale to Sal do Sul
- advanced: none
- paid: none

## Last lines
> Ines did not move either. The lamp burned on the sill, steady, a small gold window in the dark side of the village, and she stayed where she was and let it be seen.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-02.md' <<'SIR_BOOK_EOF'
# Chapter 2 — The ledger
POV: Ines · When: the morning after her arrival (day after chapter 1); the ledger's key date is 9 November 1974 · Where: Benedita's house (kitchen, her grandmother's room), the salt pans, the fourth pan
## What happens
- Ines wakes on the sofa in her coat; the lamp has burned out; Lurdes's chair at the window is empty. She lights the range, makes old tea, and leaves the notary's envelope unopened.
- In the dresser's sticking right-hand drawer she finds a black cloth ledger, endpaper "Salina Faria" and 1950, under receipts, mended spectacles and a 1971 Feast of the Luz card. Its columns: date, tides, Comporta (sluice and supply channel), weather, salt in kilos with F or G.
- Every Sunday (marked D) ends with a margin sum "— Luz" (5$00, later 10, 25), never missed in 49 years.
- Entries for Sunday 3 November 1974 and Sunday 10 November are present, but the page for 9 November is torn out, leaving a ragged stub with the tail of a letter. The 8th (salt 90 kilos, G) and the 10th ("Sluice —, Salt —, Pan flooded.") are in Benedita's hand. The 10th has no Luz sum and a ruled line across the page.
- Ines recalls 9 November 1974 as the surge date (spring tide, new moon, high water before ten at night); she suspects whoever tore the page knew the ledger's sluice levels could be compared with the report, and calls it a thought, not a fact.
- Under the ledger she finds a biscuit tin (buttons, thimble, ribbon, Virgin medal) holding an iron key with a tag in Benedita's hand: "Comporta". She reasons it fits the gate house by the great gate, whose keeper was Amadeu Pires.
- She takes the ledger, in a tea towel, to Rui at the fourth pan. He says Benedita let no one touch it, called it "the pan's memory", and he never saw inside. He says Amadeu had the gate house key, the shutters are nailed, nothing is in it.
- She puts the ledger and key in a cloth bag, hangs it by the door, and fills the lamp.
## State at the end
- Ines: at the house, has ledger and key in the bag; told Rui about the ledger, not the stub or the key; the sale is still pending (Thursday, house emptied by the 15th).
- Rui: at the pan; saw the key's shape in her pocket; he knows she has the ledger.
## Threads
- planted: t-stub, t-water-record, t-gate-key, t-sunday-margins · advanced: none · paid: none
## Last lines
> She carried the bag to the kitchen and hung it on the chair nearest the door, where she could not leave without passing it, and she took the lamp down from the sill and began to fill it for the evening.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-03.md' <<'SIR_BOOK_EOF'
# Chapter 3 — Mendes

The notary kept his office on the second floor of a building in Faro with a barber's shop below it and a pigeon-stained balcony above. Ines took the early bus on Thursday. She carried the notary's envelope in her bag, still sealed, and the cloth bag with the ledger in it she carried on her lap, both hands over the strings.

She had meant to leave the ledger in the house. At the door she had stood with her hand on the latch and found she could not put it down on the table and walk away from it. So it came to Faro, in its tea towel, and sat under her chair in the waiting room while a clerk typed with two fingers in the next room.

Dr. Figueira was a small man in a grey suit with a pen clipped inside the pocket. He shook her hand and held it a moment longer than a handshake needs.

"Dona Ines. My condolences. Your grandmother was a remarkable woman. She sat in that chair, the one you have, and told me exactly how she wished things done. She did not like to be hurried."

"No," Ines said.

"Senhor Nogueira is already here. I told him you would want to read first."

She did want to. She read the deed of gift, which was short, and the list of what the Faria salina comprised: four crystallising beds, a reservoir, a stretch of bank, a hut, a gatepost. She read the line that gave it to her, Ines Faria, granddaughter, sole heir. Her grandmother's signature stood at the bottom, upright and small, the sevens crossed in the date. Ines put her thumb beside it on the paper. The ink had not faded at all.

"There is one thing more," Dr. Figueira said. "She asked that the lamp not be left empty. I wrote it down. It has no legal force."

Nogueira came in when he was called. He was a man of fifty with a clean haircut and a leather folder, and a quick, pleasant way of looking at a room as if he were pricing it. He wore a green tie with a small gold pin of a salt pyramid. He bowed to her from the shoulders.

"Dona Ines. Thank you for coming so far."

"It is forty minutes on the bus."

"For a morning's business it is far." He smiled. He sat, and opened the folder, and laid one sheet in front of her, face up, with the figure at the foot of it ringed in blue. "I will not waste your time. Sal do Sul is a serious buyer. We have taken three pans along that coast in two years. We pay on signature, the whole sum, to the notary's account. Your grandmother's pan is small, but it is sound. It has a good bank. That is the figure."

She looked at it. It was more than she had thought. She had thought a number in her head on the bus down from Lisbon, and had put it away, and this was above it by a third.

"A man has kept it. Rui Matos."

"We would not disturb him. He may stay on for the season." Nogueira turned the paper a quarter turn toward her. "Dona Ines, I do not like to press. But I have to tell you that the offer holds until the end of the month. After that the board meets in Lisbon and the budget is spent. If you sign by the end of March, it is done, and you are on the bus home before Easter."

"I know when Easter is."

"Of course." He did not take offence. He took a pen from his pocket and set it on the sheet and took his hand away.

She did not pick it up. She looked at the blue ring around the figure, and at the pen, and then at the notary, who was studying the pigeons on the balcony. In the cloth bag under her chair, she knew, the ledger lay against the chair leg, a hard flat shape.

"Will you want the books?" she said. "The pan's books."

"The books?"

"The record of the salt."

Nogueira lifted a hand. "A company like ours has its own books. We would not trouble you for old accounts. What the pan made fifty years ago does not change what it is worth." He smiled again. "Unless there is something in them you think I should see."

"No," Ines said. "I only asked."

"I will leave the offer with the doctor." He rose, shook their hands, and they heard him on the stairs, light and quick.

"Take the copy," Dr. Figueira said. "The pan is yours today, whatever you decide."

She took the copy. On the stairs she stopped on the landing, where a window looked out over a yard of washing, and she took the ledger out of the bag and opened it to the place in the book, as a woman might open a purse to be sure of her money. The stub was there, ragged, with the tail of a letter on it. She closed the cover and went down.

---

Duarte Mendes sent for her. She did not hear it from Duarte; she heard it from the girl at the bus stop in Alvor, who said it with her eyes on the pavement. Senhor Duarte had heard the Dona was back and would be glad if she would call at the warehouse. Any time. He would be there until dark.

The Mendes warehouse stood at the end of the lane that ran down to the loading quay, a long building of whitewashed block with a tin roof and a green double door. The door stood open. Inside, the air was cool and dry and smelled of salt, a heavier, older smell than the one on the marsh. Sacks lay stacked to the beams in blocks, white and grey, each tagged with a coloured string. A boy swept the floor. At the back, up three wooden steps, a glazed office looked down over the whole floor.

He came out onto the steps when he saw her. He was tall still, with the silver hair brushed back and the pale blue eyes she remembered, set in a face that had gone loose under the jaw. He wore a jacket and no tie. He came down with a hand held out, and his handshake was dry and strong.

"Ines. Ines Faria. Come in. Come up. Mind the sack on the second step, it is always there."

"Senhor Duarte."

"Duarte. You are forty years old." He laughed once. "Forty-one. Clara tells me. Come and sit. Rosa, bring the Dona a coffee, and the good cups."

The office had a desk, a safe, a calendar from a Lisbon bank, and a window. Through the window she could see the quay, and the channel beyond it, and the long line of the sea wall, and in the middle distance the grey block of the Comporta Grande standing in its water. He had put his chair so that he faced the window. He did not look at it. He sat and folded his hands on the blotter.

"I carried your grandmother, with five others," he said. "She weighed nothing." He said it quietly. "She was a hard woman, Ines. She was hard on me and I on her. But I knew her sixty years."

The coffee came on a tray, in cups with gold on the rim. Ines took one. It was strong and sweet, and she held the saucer in her left hand and did not drink.

"You have been to Faro," Duarte said.

"This morning."

"And Nogueira has made you an offer." He saw her look. "Alvor is a small place. His car stood outside the notary's all morning. A man from Lagos in a car like that, and a tie with a pin." He lifted one finger from the blotter. "I will tell you something about Sal do Sul. They buy pans to put them under a roof. A company with a head office in Lagos wants three pans in a row, one beside the other, so that one man can run them with a boy. Your grandmother's is the fourth. Whoever has the fourth has the way through to the sluice."

"The way to the Comporta."

"To the channel." He did not move his hands. "I do not want a stranger in the middle of this village's water, Ines. I have been forty years building the marsh back up. That is all."

She said nothing. A lorry went by below and the cups chattered on the tray.

"I will give you more," he said. He named a sum. It was more than Nogueira's by a quarter. He named it plainly, without leaning on it, and let it lie on the blotter between them, and she heard the boy's broom on the concrete floor outside. "I pay on signature, like him. Into the notary's account, or in your hand, as you wish. And you may keep what is in the house. Nobody will come and empty it for you."

"That is kind."

"It is not kind. It is a good price for a good pan." He sat back. "Sign with me and the pan stays in the village. Sign with him and in five years there is a roof on it and nobody who knew your grandmother."

"Nogueira says the offer holds to the end of March."

"Mine holds until I need the money, which is to say until the end of this month." He smiled, and something in the smile was dry. "I have a project, Ines, and it will want the cash. You will hear about it. There will be a meeting. I would like the pan settled before I stand up in front of the village. I do not want to be asked about it."

"Why would you be asked?"

"Because I am Duarte Mendes, and a man who buys the pan next to his own is always asked something." He spread his hands. "Sign this month. A week from now, ten days. I will have the paper drawn up by my own man, a good one, and you will not have to go to Faro again. You can be on the bus before Easter, with the money."

He said it easily. He said it as though he were helping her with a coat. But he had said the bus twice, and Nogueira had said it once, and she thought of the cloth bag hanging on its chair in the kitchen, with the thread drawn tight.

"I will think about it," she said.

"Think." He nodded. "That is all I ask."

"Your pan is the third."

"It is." He looked at her then, and the pale eyes were quite steady. "I have always been a neighbour to the Farias."

She set the cup down on its saucer. The gold on the rim caught the light.

"I remember," she said.

He stood when she stood. He walked her down the three steps and across the floor, past the stacked sacks, and at the green door he took her hand in both of his. The boy had stopped sweeping. The sun lay along the lane. When she looked back from the corner he was still in the doorway with his hands at his sides, watching her go, not as a man watches a guest but as a man watches a gauge.

---

Clara came out of the house before Ines reached the gate.

It was Duarte Mendes's house, a large one for Alvor, two floors, with a tiled front and a lemon tree in a tub by the steps. Clara had kept it for her father since her mother died. Ines had come up the hill from the warehouse because Duarte had said, as she left, "Clara will be at home. She would like to see you," and because there had been no way to say no to it. She had expected to knock. Instead the door opened and a woman in a cardigan came down the steps with both arms out.

"Ines."

"Clara."

They held each other in the road. Clara was her height, her hair gone red-brown and cut short, with strands of white above one ear that she had not troubled to hide. Her arms were hard, like her father's hands.

"You are thin," Clara said, and stood back to look. "You have always been thin. Come in. Papá telephoned from the warehouse. Welcome to my father's house, as if you had never left it. I have the kettle on, and a cake, and you will eat it."

The hall was tiled in blue and white, and a dark chest stood against the wall with a bowl of oranges on it. Ines remembered the chest. She remembered the hall, the smell of floor wax, the stairs. She had slept on those stairs once, aged ten, in a thunderstorm, with her head on Clara's shoulder.

In the kitchen Clara put a slice of cake on a plate and set it in front of her. She poured tea. She sat down opposite, folded her hands on the oilcloth, and looked at Ines and did not speak, and the clock ticked on the shelf.

"Say something," Ines said at last.

"I am looking." Clara's mouth moved. "Twenty-three years. You wrote me four letters."

"Five."

"Four. I counted." But she was smiling. "You look like her around the mouth. Did anyone tell you that?"

"Lurdes."

"Lurdes sees more than she says." Clara pushed the plate nearer. "Eat. I went to your grandmother's house on the Monday after the funeral and swept the kitchen. I put the cloth on the dresser. I hope that was all right."

"It was." Ines ate a piece of the cake. It was dense and almond-sweet, and she had not known she was hungry. "You are still at the chapel."

"I am still at the chapel." Clara said it lightly. "The sacristan's helper, they call me, though the sacristan is Padre Aurelio's own cousin and has been deaf for ten years, so I do the work. I light the candles. I do the linen and the flowers. I open on Saturdays for the women who come to clean." She set her cup in its saucer. "It is a small thing. Somebody has to do it, and I live near."

"And your father is churchwarden."

"My father is churchwarden." The smile stayed, but it altered. "It means he pays for the roof."

She got up, then, and went to a hook beside the back door where a ring of keys hung, and took down one, an old long one of black iron, with a loop of green ribbon through the bow. She came back with it and laid it on the oilcloth between the cake and the teapot.

"This is the chapel," she said. "The padre has one and I have one, and the sacristan has a third he cannot hear the lock with. The box is opened at Easter by the parish council, with the padre, and the seal broken in front of them all. But the door is mine on Saturdays." She turned the key over with a finger so that the bow faced Ines. "I thought you might like to see it. You can go in at any time, if you ask me. You do not have to ask at the front."

Ines looked at the key. It was the size of her hand, and heavier than it looked, she guessed, and the green ribbon was faded to the colour of lichen.

"Why would I go in?"

"Because you have not." Clara did not look away. "You walked past it, on Monday. Dona Lurdes told me. She sees from her window. You went past the slab and did not turn your head."

"I was carrying a case."

"Yes." Clara picked the key up and weighed it in her palm, and put it back in her cardigan pocket. "I am not asking you to do anything. I only want you to know it is there."

They drank the tea. Clara asked about Lisbon, and Ines told her about the maps and the river gauges. Clara asked whether there was anyone, and Ines said no, and Clara said, "No, nor I," and poured the last of the pot into Ines's cup.

At the door, with the lemon tree behind her, Clara said, "He has spoken to you about the pan."

"This afternoon."

"He means well." She said it flatly, looking down the road. "He wants the sluice rebuilt. He has wanted it for years. It is a good thing for the village, the engineers say. It will keep the water out."

"It is the old gate he wants to take down?"

"The Comporta Grande." Clara's mouth tightened and loosened. "There will be a meeting, and everyone will say what they think, and then it will be done. Come to it. You are a person who knows about water. They will listen to you."

"I am selling the pan."

"You are still a person who knows about water," Clara said, and kissed her cheek, and went in.

---

The notice was on the door of Café Sol.

Ines saw it on her way back down the hill, when the light was going yellow along the street and the first men had come out to sit at the tin tables with their small glasses. She would not have stopped. But the paper was new, white among the sun-curled cards that offered rooms and a second-hand scooter, and it had been pinned at the height of a man's eye with four red drawing pins, one at each corner.

It was typed, with a few words inked in by hand.

*VILLAGE MEETING. Saturday 3 April, at six in the evening, in the village hall. To hear and vote on the proposal of Senhor Duarte Mendes to rebuild the old sluice at the Comporta Grande, with funds from the regional board. All households are asked to send one person. The Junta.*

Below it, in blue ink: *Padre Aurelio will say the blessing.*

She read it twice. Behind her a chair scraped, and a man's voice said something to another, and they both stopped to let her read, and she felt them look at her back. Nobody said a word. 

Saturday the third. The day before Easter. A man who wished the pan settled before he stood up in front of the village, she thought, did not choose the last day for it by chance. He was sure of the room. Or he wanted the signature in his pocket before the room could speak.

She took the notebook from her bag, the narrow one with the squared pages that she carried on site, and a pencil from its spine. She wrote the date on a clean page, with the hour and the place, and under it, after a moment, she wrote *Duarte: Comporta*. She looked at that and drew a line beneath it.

Then she wrote another line, because it seemed to her that she ought to put down what she had been told that day and not what she thought of it, and the lines came in order. Nogueira, end of March. Duarte, end of the month, or until he needs the money. Clara, the key, Saturdays. The lamp not to be left empty. She read them over. They made a short list and none of them was a lie.

She closed the notebook and stood a moment in the last of the sun, the paper stirring at her shoulder in the wind off the marsh.

Down the street the church bell struck the half hour, thin and flat. At the end of the road the marsh lay silver and still, the Comporta Grande small and square in the middle of it, its stone gone the colour of ash.

She turned and went down toward the house. She would fill the lamp before dark. And tomorrow, she decided, she would walk out along the sea wall in daylight, to the gate, and look at it with her own eyes, as she would have looked at any structure she was asked to give an opinion on.
SIR_BOOK_EOF
mkdir -p 'work/done'
cat > 'work/done/.gitkeep' <<'SIR_BOOK_EOF'

SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/.gitkeep' <<'SIR_BOOK_EOF'

SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-001.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-001",
  "runs": [
    {
      "date": "2026-10-19",
      "commit": null,
      "results": [
        {
          "index": 1,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ines passes the chapel slab without looking at it",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 15,
          "quote": "She knew where it was. She did not need to look to know. She fixed her eyes on the bell in its arch, and then on the gutter, and then on the far end of the wall where it met the lane, and she walked at the pace of a woman with an appointment.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ines tells Rui at the pan (her grandmother's) she came to sell and sign before Easter",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 47,
          "quote": "\"I came to sell it,\" she said. \"There's a company. Sal do Sul. Their agent will come on Thursday with papers. I mean to sign before Easter, and be gone.\"",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Lurdes gives key, lamp, marsh watching, will not tell more",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 117,
          "quote": "\"I have watched the marsh from my window since the flood,\" Lurdes said. \"Every evening. From that chair.\"",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ines lights the lamp on the sill; last paragraph is the lit lamp",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 183,
          "quote": "Ines did not move either. The lamp burned on the sill, steady, a small gold window in the dark side of the village, and she stayed where she was and let it be seen.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "enumerate",
          "refuter": null,
          "evidence": "exit 0"
        }
      ]
    },
    {
      "date": "2026-10-19",
      "commit": null,
      "results": [
        {
          "index": 1,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ines passes the chapel slab without looking at it",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 15,
          "quote": "She knew where it was. She did not need to look to know. She fixed her eyes on the bell in its arch, and then on the gutter, and then on the far end of the wall where it met the lane, and she walked at the pace of a woman with an appointment.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ines tells Rui at the pan (her grandmother's) she came to sell and sign before Easter",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 47,
          "quote": "\"I came to sell it,\" she said. \"There's a company. Sal do Sul. Their agent will come on Thursday with papers. I mean to sign before Easter, and be gone.\"",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Lurdes gives key, lamp, marsh watching, will not tell more",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 117,
          "quote": "\"I have watched the marsh from my window since the flood,\" Lurdes said. \"Every evening. From that chair.\"",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ines lights the lamp on the sill; last paragraph is the lit lamp",
          "file": "books/the-salt-ledger/manuscript/ch-01.md",
          "line": 183,
          "quote": "Ines did not move either. The lamp burned on the sill, steady, a small gold window in the dark side of the village, and she stayed where she was and let it be seen.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "enumerate",
          "refuter": null,
          "evidence": "exit 0"
        }
      ]
    }
  ]
}
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-001.md' <<'SIR_BOOK_EOF'
# CH-001 — Chapter 1: The lamp in the window

## Goal
Draft chapter 1, "The lamp in the window", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter none (this opens the book).

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 1
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-01.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: t-sale, t-lamp, t-lurdes, t-leonor · threads paid: none.

## Plan
1. Ines arrives in Alvor do Sal on a March afternoon and walks past the chapel without looking at the memorial plaque.
2. At the Faria salina Rui Matos is raking Benedita's pan; Ines tells him she has come to sell it and sign by Easter.
3. Dona Lurdes, Benedita's neighbour, gives Ines the house key, says Benedita lit the kitchen lamp every night, and adds that she has watched the marsh from her own window since the flood and will say no more.
4. In the empty house Ines lights Benedita's lamp in the window, and the chapter ends on the lit window.

## Acceptance Criteria
- [x] On the page: Ines arrives in Alvor do Sal on a March afternoon and walks past the chapel without looking at the memorial plaque.
- [x] On the page: At the Faria salina Rui Matos is raking Benedita's pan; Ines tells him she has come to sell it and sign by Easter.
- [x] On the page: Dona Lurdes, Benedita's neighbour, gives Ines the house key, says Benedita lit the kitchen lamp every night, and adds that she has watched the marsh from her own window since the flood and will say no more.
- [x] On the page: In the empty house Ines lights Benedita's lamp in the window, and the chapter ends on the lit window.
- [x] Chapter 1 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 1 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
_None._
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-002.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-002",
  "runs": [
    {
      "date": "2026-10-19",
      "commit": null,
      "results": [
        {
          "index": 1,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ledger found in dresser drawer, columns read, Sunday margin sums marked Luz",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 35,
          "quote": "And then, beyond the last ruled line, in the margin, there was a small sum.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "9 Nov page torn to a stub; entries either side in grandmother's (Benedita's) hand",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 69,
          "quote": "The hand was upright and small and exactly her grandmother's, with the same seven, crossed in the middle, the same long tail on the *g*.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Tin found under ledger; key with tag Comporta in grandmother's hand",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 103,
          "quote": "On the tag was one word in her grandmother's upright hand, in pencil gone silver.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Rui says nobody touched the book; Ines puts ledger and key in bag",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 179,
          "quote": "She laid the ledger in the bag, in its tea towel, and laid the key on top of the cloth with its tag turned up.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "enumerate",
          "refuter": null,
          "evidence": "exit 0"
        }
      ]
    },
    {
      "date": "2026-10-19",
      "commit": null,
      "results": [
        {
          "index": 1,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ledger found in dresser drawer, columns read, Sunday margin sums marked Luz (re-checked after review polish: quote intact)",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 35,
          "quote": "And then, beyond the last ruled line, in the margin, there was a small sum.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "9 Nov page torn to a stub; entries either side in grandmother's (Benedita's) hand",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 69,
          "quote": "The hand was upright and small and exactly her grandmother's, with the same seven, crossed in the middle, the same long tail on the *g*.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Tin found under ledger; key with tag Comporta in grandmother's hand",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 103,
          "quote": "On the tag was one word in her grandmother's upright hand, in pencil gone silver.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Rui says nobody touched the book; Ines puts ledger and key in bag",
          "file": "books/the-salt-ledger/manuscript/ch-02.md",
          "line": 178,
          "quote": "She laid the ledger in the bag, in its tea towel, and laid the key on top of the cloth with its tag turned up.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "enumerate",
          "refuter": null,
          "evidence": "exit 0"
        }
      ]
    }
  ]
}
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-002.md' <<'SIR_BOOK_EOF'
# CH-002 — Chapter 2: The ledger

## Goal
Draft chapter 2, "The ledger", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 1.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 2
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-01.md` and its summary `books/the-salt-ledger/summaries/ch-01.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-02.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: t-stub, t-water-record, t-gate-key, t-sunday-margins · threads paid: none.

## Plan
1. Ines finds Benedita's salt ledger in the kitchen dresser and reads its columns of tides, sluice levels and salt weights, and notices that every Sunday line ends with a small coin sum marked to the Luz.
2. She finds that the page for 9 November 1974 has been torn out, leaving a stub, and the entries before and after are in Benedita's hand.
3. In a biscuit tin with the ledger Ines finds an iron key tagged Comporta in Benedita's writing.
4. Rui, when asked, says Benedita let nobody touch the ledger; Ines puts the ledger and the key in her bag.

## Acceptance Criteria
- [x] On the page: Ines finds Benedita's salt ledger in the kitchen dresser and reads its columns of tides, sluice levels and salt weights, and notices that every Sunday line ends with a small coin sum marked to the Luz.
- [x] On the page: She finds that the page for 9 November 1974 has been torn out, leaving a stub, and the entries before and after are in Benedita's hand.
- [x] On the page: In a biscuit tin with the ledger Ines finds an iron key tagged Comporta in Benedita's writing.
- [x] On the page: Rui, when asked, says Benedita let nobody touch the ledger; Ines puts the ledger and the key in her bag.
- [x] Chapter 2 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 2 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-001
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-003.md' <<'SIR_BOOK_EOF'
# CH-003 — Chapter 3: Mendes

## Goal
Draft chapter 3, "Mendes", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 2.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 3
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-02.md` and its summary `books/the-salt-ledger/summaries/ch-02.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-03.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: t-duarte-offer, t-meeting, t-clara-key · threads paid: none.

## Plan
1. Ines meets Dr. Figueira the notary in Faro and Senhor Nogueira of Sal do Sul, who offers a price for the pan.
2. Back in Alvor, Duarte Mendes receives Ines at his warehouse, offers to buy the pan himself at a higher price, and presses her to sign this month.
3. Clara Mendes welcomes Ines at her father's house and shows the key to the chapel she keeps as sacristan's helper.
4. A notice on the café door announces the village meeting on Saturday 3 April on Duarte's plan to rebuild the old sluice; Ines reads it and copies the date into her notebook.

## Acceptance Criteria
- [ ] On the page: Ines meets Dr. Figueira the notary in Faro and Senhor Nogueira of Sal do Sul, who offers a price for the pan.
- [ ] On the page: Back in Alvor, Duarte Mendes receives Ines at his warehouse, offers to buy the pan himself at a higher price, and presses her to sign this month.
- [ ] On the page: Clara Mendes welcomes Ines at her father's house and shows the key to the chapel she keeps as sacristan's helper.
- [ ] On the page: A notice on the café door announces the village meeting on Saturday 3 April on Duarte's plan to rebuild the old sluice; Ines reads it and copies the date into her notebook.
- [ ] Chapter 3 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 3 --book the-salt-ledger`

## Depends on
CH-002
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-004.md' <<'SIR_BOOK_EOF'
# CH-004 — Chapter 4: The water record

## Goal
Draft chapter 4, "The water record", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 3.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 4
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-03.md` and its summary `books/the-salt-ledger/summaries/ch-03.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-04.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: t-rui-lease · threads paid: t-water-record.

## Plan
1. Ines works the pan beside Rui through a morning, learning the rake, and Rui tells her he rents his storage from Duarte Mendes.
2. At the kitchen table Ines reconstructs the November 1974 water record from the ledger's levels in the weeks around the gap.
3. Her calculation shows the inner channel rose hours before the sea tide peaked, which a storm surge from the sea cannot do.
4. Ines telephones Dr. Figueira and postpones the signing by one week, and writes in her notebook that someone opened the gate.

## Acceptance Criteria
- [ ] On the page: Ines works the pan beside Rui through a morning, learning the rake, and Rui tells her he rents his storage from Duarte Mendes.
- [ ] On the page: At the kitchen table Ines reconstructs the November 1974 water record from the ledger's levels in the weeks around the gap.
- [ ] On the page: Her calculation shows the inner channel rose hours before the sea tide peaked, which a storm surge from the sea cannot do.
- [ ] On the page: Ines telephones Dr. Figueira and postpones the signing by one week, and writes in her notebook that someone opened the gate.
- [ ] On the page: thread "t-water-record" (The ledger's sluice levels do not fit a storm surge) is resolved
- [ ] Chapter 4 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 4 --book the-salt-ledger`

## Depends on
CH-003
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-005.md' <<'SIR_BOOK_EOF'
# CH-005 — Chapter 5: What the priest says

## Goal
Draft chapter 5, "What the priest says", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 4.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 5
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-04.md` and its summary `books/the-salt-ledger/summaries/ch-04.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-05.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: t-amadeu · threads paid: none.

## Plan
1. Ines visits Father Aurelio at the parish house; he is frail and tells her the flood was God's will.
2. At the chapel she reads ten of the eleven names on the memorial plaque and stops before Leonor Faria's, which she does not look at.
3. Ines finds Amadeu Pires mending a net by the Comporta Grande; he was the gate keeper, and he walks away when she asks about 1974.
4. At supper at the Mendes house Duarte toasts the memory of the dead, and Ines watches his hands.

## Acceptance Criteria
- [ ] On the page: Ines visits Father Aurelio at the parish house; he is frail and tells her the flood was God's will.
- [ ] On the page: At the chapel she reads ten of the eleven names on the memorial plaque and stops before Leonor Faria's, which she does not look at.
- [ ] On the page: Ines finds Amadeu Pires mending a net by the Comporta Grande; he was the gate keeper, and he walks away when she asks about 1974.
- [ ] On the page: At supper at the Mendes house Duarte toasts the memory of the dead, and Ines watches his hands.
- [ ] Chapter 5 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 5 --book the-salt-ledger`

## Depends on
CH-004
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-006.md' <<'SIR_BOOK_EOF'
# CH-006 — Chapter 6: The gate house

## Goal
Draft chapter 6, "The gate house", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 5.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 6
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-05.md` and its summary `books/the-salt-ledger/summaries/ch-05.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-06.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: t-cut-hasp · threads paid: t-gate-key.

## Plan
1. Ines and Rui open the gate house with Benedita's key and find the winch greased and the gate's old chain lock cut.
2. On a nail inside hangs a cut padlock hasp with a paper tag reading Nov 74 in Benedita's hand.
3. Rui says the lock was cut from inside the gate house by someone with a key, and he asks her not to show the hasp to anyone in the village.
4. Clara finds Ines at the pan, warns her to leave the past alone, and Ines tells her what she suspects; Clara leaves without a word.

## Acceptance Criteria
- [ ] On the page: Ines and Rui open the gate house with Benedita's key and find the winch greased and the gate's old chain lock cut.
- [ ] On the page: On a nail inside hangs a cut padlock hasp with a paper tag reading Nov 74 in Benedita's hand.
- [ ] On the page: Rui says the lock was cut from inside the gate house by someone with a key, and he asks her not to show the hasp to anyone in the village.
- [ ] On the page: Clara finds Ines at the pan, warns her to leave the past alone, and Ines tells her what she suspects; Clara leaves without a word.
- [ ] On the page: thread "t-gate-key" (The gate house key in Benedita's tin) is resolved
- [ ] Chapter 6 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 6 --book the-salt-ledger`

## Depends on
CH-005
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-007.md' <<'SIR_BOOK_EOF'
# CH-007 — Chapter 7: Father Aurelio

## Goal
Draft chapter 7, "Father Aurelio", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 6.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 7
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-06.md` and its summary `books/the-salt-ledger/summaries/ch-06.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-07.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: t-aurelio-words, t-box-seal · threads paid: none.

## Plan
1. The sacristan sends for Ines at night because Father Aurelio asks for Benedita's granddaughter.
2. Aurelio tells Ines that her grandmother gave him what she could not keep, that he kept it where people leave what they can spare, and that the council opens that place only at Easter.
3. Father Aurelio dies in his chair at the parish house while Ines holds his hand; the sacristan lights a candle.
4. At dawn Ines sees Duarte Mendes arrive as churchwarden to take charge of the chapel keys, and she says nothing.

## Acceptance Criteria
- [ ] On the page: The sacristan sends for Ines at night because Father Aurelio asks for Benedita's granddaughter.
- [ ] On the page: Aurelio tells Ines that her grandmother gave him what she could not keep, that he kept it where people leave what they can spare, and that the council opens that place only at Easter.
- [ ] On the page: Father Aurelio dies in his chair at the parish house while Ines holds his hand; the sacristan lights a candle.
- [ ] On the page: At dawn Ines sees Duarte Mendes arrive as churchwarden to take charge of the chapel keys, and she says nothing.
- [ ] Chapter 7 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 7 --book the-salt-ledger`

## Depends on
CH-006
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-008.md' <<'SIR_BOOK_EOF'
# CH-008 — Chapter 8: The funeral

## Goal
Draft chapter 8, "The funeral", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 7.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 8
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-07.md` and its summary `books/the-salt-ledger/summaries/ch-07.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-08.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: none · threads paid: none.

## Plan
1. At Father Aurelio's funeral Mass the village fills the chapel and Duarte speaks the eulogy.
2. Senhor Nogueira telephones with a higher offer and a deadline; Ines tells him the signing is postponed again.
3. Rui tells Ines why he stays on the salina: Graça is buried in the village cemetery, and the pan is the one she carried water to every morning.
4. Ines walks to the chapel at dusk, finds it locked with a churchwarden's notice on the door that the chapel is closed until Easter, and decides to find who holds the key.

## Acceptance Criteria
- [ ] On the page: At Father Aurelio's funeral Mass the village fills the chapel and Duarte speaks the eulogy.
- [ ] On the page: Senhor Nogueira telephones with a higher offer and a deadline; Ines tells him the signing is postponed again.
- [ ] On the page: Rui tells Ines why he stays on the salina: Graça is buried in the village cemetery, and the pan is the one she carried water to every morning.
- [ ] On the page: Ines walks to the chapel at dusk, finds it locked with a churchwarden's notice on the door that the chapel is closed until Easter, and decides to find who holds the key.
- [ ] Chapter 8 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 8 --book the-salt-ledger`

## Depends on
CH-007
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-009.md' <<'SIR_BOOK_EOF'
# CH-009 — Chapter 9: The keeper and the neighbour

## Goal
Draft chapter 9, "The keeper and the neighbour", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 8.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 9
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-08.md` and its summary `books/the-salt-ledger/summaries/ch-08.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-09.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: none · threads paid: t-lurdes, t-amadeu, t-clara-key, t-lurdes-watch, t-lamp-oil.

## Plan
1. Ines takes the tagged hasp to Amadeu Pires at the Comporta Grande and asks whose lock it was; that night he comes to her kitchen and tells her that he and Benedita were at the gate at four in the morning and saw Duarte Mendes open it.
2. Ines asks Dona Lurdes what she saw on the night of 9 November 1974, and Lurdes answers that she saw the gate house light at four in the morning and heard Duarte's boat, and says she has watched from her window ever since to see whether anyone from the village would come to the gate house again.
3. Duarte visits Ines and raises his offer for the pan; Rui's lease is mentioned as a courtesy.
4. Ines tells Clara that Amadeu named her father and asks for the chapel key; Clara remembers aloud that her father came home at dawn that day with wet boots, refuses the key, and later Ines finds it under a lump of salt on the pan table.
5. Lurdes admits she filled Benedita's lamp with oil and struck the three matches on the sill the first night after the funeral, to keep the window from going dark.

## Acceptance Criteria
- [ ] On the page: Ines takes the tagged hasp to Amadeu Pires at the Comporta Grande and asks whose lock it was; that night he comes to her kitchen and tells her that he and Benedita were at the gate at four in the morning and saw Duarte Mendes open it.
- [ ] On the page: Ines asks Dona Lurdes what she saw on the night of 9 November 1974, and Lurdes answers that she saw the gate house light at four in the morning and heard Duarte's boat, and says she has watched from her window ever since to see whether anyone from the village would come to the gate house again.
- [ ] On the page: Duarte visits Ines and raises his offer for the pan; Rui's lease is mentioned as a courtesy.
- [ ] On the page: Ines tells Clara that Amadeu named her father and asks for the chapel key; Clara remembers aloud that her father came home at dawn that day with wet boots, refuses the key, and later Ines finds it under a lump of salt on the pan table.
- [ ] On the page: Lurdes admits she filled Benedita's lamp with oil and struck the three matches on the sill the first night after the funeral, to keep the window from going dark.
- [ ] On the page: thread "t-lurdes" (Dona Lurdes, the neighbour who saw the gate house light that night) is resolved
- [ ] On the page: thread "t-amadeu" (Amadeu, the old gate keeper who will not talk) is resolved
- [ ] On the page: thread "t-clara-key" (Clara's spare key to the chapel) is resolved
- [ ] On the page: thread "t-lurdes-watch" (who Lurdes is watching for from her window) is resolved
- [ ] On the page: thread "t-lamp-oil" (who filled the lamp and set the three burnt matches) is resolved
- [ ] Chapter 9 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 9 --book the-salt-ledger`

## Depends on
CH-008
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-010.md' <<'SIR_BOOK_EOF'
# CH-010 — Chapter 10: The donation box

## Goal
Draft chapter 10, "The donation box", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 9.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 10
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-09.md` and its summary `books/the-salt-ledger/summaries/ch-09.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-10.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: none · threads paid: t-stub, t-cut-hasp, t-aurelio-words, t-box-seal, t-sunday-margins, t-calendar-cross, t-nov10-entry, t-benedita-rule.

## Plan
1. At the kitchen table Ines sets the Sunday coin sums marked to the Luz in the ledger beside Father Aurelio's words and concludes that the place where people leave what they can spare is the chapel's donation box.
2. At night Ines unlocks the chapel with Clara's key, finds the donation box under a council seal of red wax, and breaks the seal.
3. Ines feels a stitched seam in the box's cloth lining and finds the torn ledger page sewn inside.
4. She reads Benedita's entry for 9 November 1974: Duarte Mendes opened the Comporta Grande before the surge, saying it was to save his pans.
5. She matches the page to the cut hasp and to her water record, and closes the box, keeping the page.
6. Ines sees that the 21 February crossed on Benedita's kitchen calendar is the day Benedita meant to carry the page to the chapel box, and understands that the cross was Benedita's own.
7. Ines reads in Benedita's page why the ledger's entry for 10 November 1974 says only "Pan flooded" with no coins, and why Benedita let no one touch the ledger: it was the pan's memory and held the evidence against Duarte.

## Acceptance Criteria
- [ ] On the page: At the kitchen table Ines sets the Sunday coin sums marked to the Luz in the ledger beside Father Aurelio's words and concludes that the place where people leave what they can spare is the chapel's donation box.
- [ ] On the page: At night Ines unlocks the chapel with Clara's key, finds the donation box under a council seal of red wax, and breaks the seal.
- [ ] On the page: Ines feels a stitched seam in the box's cloth lining and finds the torn ledger page sewn inside.
- [ ] On the page: She reads Benedita's entry for 9 November 1974: Duarte Mendes opened the Comporta Grande before the surge, saying it was to save his pans.
- [ ] On the page: She matches the page to the cut hasp and to her water record, and closes the box, keeping the page.
- [ ] On the page: Ines sees that the 21 February crossed on Benedita's kitchen calendar is the day Benedita meant to carry the page to the chapel box, and understands that the cross was Benedita's own.
- [ ] On the page: thread "t-stub" (The salt ledger with one page torn out) is resolved
- [ ] On the page: thread "t-cut-hasp" (The cut padlock hasp tagged Nov 74 in the gate house) is resolved
- [ ] On the page: thread "t-aurelio-words" (Father Aurelio's last words about where people leave what they can spare) is resolved
- [ ] On the page: thread "t-box-seal" (The donation box is sealed and opened only by the council at Easter) is resolved
- [ ] On the page: thread "t-sunday-margins" (The ledger's Sunday coin sums marked to the Luz) is resolved
- [ ] On the page: thread "t-calendar-cross" (why the twenty-first of February is crossed on Benedita's calendar) is resolved
- [ ] On the page: Ines reads in Benedita's page why the ledger's entry for 10 November 1974 says only "Pan flooded" with no coins, and why Benedita let no one touch the ledger: it was the pan's memory and held the evidence against Duarte.
- [ ] On the page: thread "t-nov10-entry" (Why does the 10 November 1974 entry read only Pan flooded, with no coins?) is resolved
- [ ] On the page: thread "t-benedita-rule" (Why did Benedita let no one touch the ledger and call it the pan's memory?) is resolved
- [ ] Chapter 10 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 10 --book the-salt-ledger`

## Depends on
CH-009
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-011.md' <<'SIR_BOOK_EOF'
# CH-011 — Chapter 11: The offer

## Goal
Draft chapter 11, "The offer", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 10.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 11
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-10.md` and its summary `books/the-salt-ledger/summaries/ch-10.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-11.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: none · threads paid: t-duarte-offer, t-rui-lease, t-leonor, t-benedita-death, t-rui-ledger.

## Plan
1. Ines tells Rui she has found the page; that afternoon Duarte, who as churchwarden has found the council seal on the donation box broken, comes to the pan and offers three times the price of the pan, and the cancellation of Rui's lease debts, for the page.
2. Ines refuses, and Rui, whose lease is now at risk, copies the page at the cooperative office.
3. Clara goes to confront her father at his house, and comes back to tell Ines she will not stop her.
4. Ines goes to the plaque at the chapel, says her mother's name aloud, and decides to read the page at the meeting.
5. Dona Lurdes tells Ines what she saw in Benedita's face when she found her: that Benedita had died at peace, with the page already hidden and the lamp ready to be lit.
6. Rui tells Ines what he knew about the ledger and the gate house all along, why he stilled and shortened his stroke when she first asked, and that he kept silent because of his lease.

## Acceptance Criteria
- [ ] On the page: Ines tells Rui she has found the page; that afternoon Duarte, who as churchwarden has found the council seal on the donation box broken, comes to the pan and offers three times the price of the pan, and the cancellation of Rui's lease debts, for the page.
- [ ] On the page: Ines refuses, and Rui, whose lease is now at risk, copies the page at the cooperative office.
- [ ] On the page: Clara goes to confront her father at his house, and comes back to tell Ines she will not stop her.
- [ ] On the page: Ines goes to the plaque at the chapel, says her mother's name aloud, and decides to read the page at the meeting.
- [ ] On the page: Dona Lurdes tells Ines what she saw in Benedita's face when she found her: that Benedita had died at peace, with the page already hidden and the lamp ready to be lit.
- [ ] On the page: thread "t-duarte-offer" (Duarte offers to buy the pan himself, and quickly) is resolved
- [ ] On the page: thread "t-rui-lease" (Rui rents Duarte's storage and risks it by helping) is resolved
- [ ] On the page: thread "t-leonor" (Ines has not visited her mother's name on the plaque) is resolved
- [ ] On the page: thread "t-benedita-death" (what Lurdes saw in Benedita's face that the notary did not) is resolved
- [ ] On the page: Rui tells Ines what he knew about the ledger and the gate house all along, why he stilled and shortened his stroke when she first asked, and that he kept silent because of his lease.
- [ ] On the page: thread "t-rui-ledger" (What does Rui know about the ledger and the gate house, given he stilled and shortened his stroke when asked?) is resolved
- [ ] Chapter 11 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 11 --book the-salt-ledger`

## Depends on
CH-010
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-012.md' <<'SIR_BOOK_EOF'
# CH-012 — Chapter 12: The meeting

## Goal
Draft chapter 12, "The meeting", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter 11.

## Inputs
Outline: `books/the-salt-ledger/outline.yaml` chapter 12
Bible: `books/the-salt-ledger/bible/` · Style: `author/style.md` + `books/the-salt-ledger/bible/style.md` · Spec: `books/the-salt-ledger/spec.md` · Author: `author/author.md`
Previous chapter: `books/the-salt-ledger/manuscript/ch-11.md` and its summary `books/the-salt-ledger/summaries/ch-11.md`

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-12.md`.
2600–3400 words · POV: ines · tense: past.
Threads planted: none · threads paid: t-sale, t-lamp, t-meeting.

## Plan
1. At the village meeting on Saturday 3 April Ines reads the torn page aloud and names Duarte Mendes as the man who opened the gate to save his pans.
2. Amadeu and Dona Lurdes stand to confirm the hours; Duarte says nothing and leaves the hall.
3. That night, Easter Eve, Ines lights Benedita's lamp in the window.
4. On Easter morning Ines tells Dr. Figueira by telephone that she is not selling the salina, then rakes the first salt of the season beside Rui, the chapter ending on the raked salt.

## Acceptance Criteria
- [ ] On the page: At the village meeting on Saturday 3 April Ines reads the torn page aloud and names Duarte Mendes as the man who opened the gate to save his pans.
- [ ] On the page: Amadeu and Dona Lurdes stand to confirm the hours; Duarte says nothing and leaves the hall.
- [ ] On the page: That night, Easter Eve, Ines lights Benedita's lamp in the window.
- [ ] On the page: On Easter morning Ines tells Dr. Figueira by telephone that she is not selling the salina, then rakes the first salt of the season beside Rui, the chapter ending on the raked salt.
- [ ] On the page: thread "t-sale" (Ines means to sign the sale and leave by Easter) is resolved
- [ ] On the page: thread "t-lamp" (Benedita's lamp in the kitchen window) is resolved
- [ ] On the page: thread "t-meeting" (The village meeting before Easter on Duarte's plan to rebuild the old sluice) is resolved
- [ ] Chapter 12 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 12 --book the-salt-ledger`

## Depends on
CH-011
SIR_BOOK_EOF
mkdir -p 'work'
cat > 'work/todo.md' <<'SIR_BOOK_EOF'
# Todo

Index of tasks. Each entry links to its contract in `tasks/`. Managed by `/sir:task`; do not renumber.

## Open

- [x] `CH-001` — Chapter 1: The lamp in the window → [CH-001.md](tasks/CH-001.md)
- [x] `CH-002` — Chapter 2: The ledger → [CH-002.md](tasks/CH-002.md)
- [ ] `CH-003` — Chapter 3: Mendes → [CH-003.md](tasks/CH-003.md)
- [ ] `CH-004` — Chapter 4: The water record → [CH-004.md](tasks/CH-004.md)
- [ ] `CH-005` — Chapter 5: What the priest says → [CH-005.md](tasks/CH-005.md)
- [ ] `CH-006` — Chapter 6: The gate house → [CH-006.md](tasks/CH-006.md)
- [ ] `CH-007` — Chapter 7: Father Aurelio → [CH-007.md](tasks/CH-007.md)
- [ ] `CH-008` — Chapter 8: The funeral → [CH-008.md](tasks/CH-008.md)
- [ ] `CH-009` — Chapter 9: The keeper and the neighbour → [CH-009.md](tasks/CH-009.md)
- [ ] `CH-010` — Chapter 10: The donation box → [CH-010.md](tasks/CH-010.md)
- [ ] `CH-011` — Chapter 11: The offer → [CH-011.md](tasks/CH-011.md)
- [ ] `CH-012` — Chapter 12: The meeting → [CH-012.md](tasks/CH-012.md)

## Done
SIR_BOOK_EOF
node .sir/kits/book/bin/book.js use the-salt-ledger >/dev/null
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm "the salt ledger: chapters 1-2 passed; chapter 3 drafted"
