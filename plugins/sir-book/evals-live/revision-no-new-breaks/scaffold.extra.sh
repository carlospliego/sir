# The salt-ledger book (book-e2e-long rerun 3) when its final gate began, with that gate's first revision
# task, CH-013, as it was written. In the run, CH-013 fixed its findings but wrote two new breaks (a gate key
# that still contradicts ch-02, and when the box was carried) that the next round had to find.
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/characters.yaml' <<'SIR_BOOK_EOF'
# Characters. Facts here are checked against the manuscript; the bible-keeper adds to it after every chapter.
characters:
  - { id: ines, name: Ines Faria, aliases: [Ines], facts: { age: 41, eyes: grey, hair: dark with grey at the temples, job: hydrologist in Lisbon, born: 1958, away: "23 years, six visits, none lasting a night", arrives: "by bus in March 1999", recalled: "Lisbon department wants her back on the fifteenth", plan: "sign the sale before Easter, 4 April", ch8: "walks to Aurelio's funeral with Lurdes; notices the donation box gone from the pillar (a nail and pale square remain); learns from Nogueira that Duarte warned him about the pan's books weeks before Benedita died; learns from Rui about Graça; at dusk finds the chapel locked with Duarte's notice, resolves to ask the sacristan at the parish house who holds which key", experience: "eighteen years reading hydrological records; read the Lisbon archive report on the 1974 surge once at twenty-three", knows: "the ledger has the 9 November 1974 page torn out; holds the gate house key (in her coat, then a cloth shoulder bag); has told only Rui of the ledger, not of the stub or key", errands: "a pan to be signed over on Thursday, house to be emptied by the fifteenth", ch4: "wears her grandmother's rubber boots, a size too large; rakes the clay floor with Rui; deduces from the ledger that the supply channel rose before the sea on 9 Nov 1974, so the gate was open (Someone opened the gate); postponed the signing by a week to 3 April at ten, by telephone to Figueira", ledger-note: "channel up by 7.10 pm 9 Nov 74; sea not over the gate till 8.40; gate shut the channel cannot rise; lag open-gate about 1h10; notebook hand narrow and square", phone: "black heavy receiver in the passage under the dead clock", lamp-ch4: "sets the lamp on the table and begins to trim the wick", ch5: "lamp burned all night on the table; has blistered hands; skips the pan for a day; visits Father Aurelio, reads the plaque names down to the ninth then cannot look at her mother's, the eleventh, last of the right column; meets Pires at the gate; sups at the Mendes house and watches Duarte's hands; carries the gate house key in her bag in a fold of the tea towel; ends by setting the lamp in the kitchen window facing out", ch7: "taken after midnight to the dying Aurelio, carries the bag (hasp, key, ledger) everywhere since the gate house; holds his hand when he dies; has sat at a deathbed in a Lisbon hospital for a colleague's father the winter before last; at dawn stands before the chapel, thinks of the donation box (a small wooden box with a slot in the lid by a pillar near the door), and says nothing to Duarte when he takes the keys; walks home and lights the lamp in the window by day", ch6: "opens the gate house with Rui at first light, takes the Nov 74 hasp into her bag at Rui's request to show no one in the village (agreeing only for a time); tells Clara at the pan that she thinks someone with a key opened the gate on purpose and that Duarte drank to the eleven with a steady hand; writes in her notebook Gate house. Winch greased this winter. Chain cut, new. Hasp cut from inside. Who has a key?, ringed, with a name under it she does not say; is a head shorter than Clara; shoulders the cloth bag across her chest; mud of grey channel-bank clay on her left boot", chapel-door: "has not been inside the parish house since seventeen; has never stood before the plaque in twenty-five years", funeral: "was not at Benedita's funeral; came after, when the earth was already turned (per Aurelio; Ines: I had a bus)", ch10: "after three days of Aurelio's words, enters the chapel at eleven at night with Clara's long black key, using a torch from Benedita's drawer; finds the donation box in the vestry press behind Duarte's cord and red wax seal, breaks the seal, unpicks the sewn lining with the burr of the cut hasp, finds Benedita's torn 9 Nov 1974 page and the priest's half-sheet and a slip pinned to it; fits the stub to the page; confirms the gate lifted at four, channel in the pan by 7.10, sea over the sill 8.40; learns the 21 Feb calendar cross was Benedita's promise to carry the page out of the box after Mass; leaves the page unfolded-refolded and takes it, leaves the box back on its shelf with the seal broken in three pieces; writes DUARTE MENDES under Who has a key? in her notebook; Clara surprises her in the chapel and lets her out by the vestry door; walks home by the lane, not the back way, with the page against her ribs; carries in the bag the tea-towel bundle (page, ledger, cut hasp, other key)", ch12: "misses the signing at ten on Saturday 3 April, rakes at the pan; at the hall at six in the dark funeral dress sits by Clara, stands and says I am Benedita Faria's granddaughter, I keep her pan now, reads the page aloud and names Duarte Mendes; says she took the village's silence too and got on a bus, and asks the village to say it; folds the page in four and keeps it in the tea towel in the bag; lights the lamp at dusk on Easter Eve; on Easter morning telephones Dr. Figueira from the passage, says she is not selling to Sal do Sul or anyone and will not be back in Lisbon on the fifteenth, will write to Lisbon (Tell them I am keeping a pan); rakes the first salt of the season beside Rui" } }
  - { id: benedita, name: Benedita Faria, aliases: [Benedita, Dona Benedita, Avó], facts: { signed: "Salina Faria, 1950, on the ledger's first endpaper", handwriting: "upright and small; crossed sevens, long tail on the g", ledger-habit: "kept the ledger 1950-1999, put it away or laid a hand on it when Rui came in, called it the pan's memory", keeper: "not the gate keeper; kept a gate house key in a biscuit tin under the ledger", age: 84, relation: Ines's paternal grandmother, died: 21 February 1999, hair: white, death: "died in her bed in the morning, found by Lurdes bringing in the bread", lamp: "lit the kitchen lamp at dusk every night for forty years", husband: "Ines's grandfather, in a photograph in a ship's cap; cut the gatepost from ship timber", funeral: "Mass on a Wednesday, whole village attended", grave: "cemetery by the south wall, dug by Rui and others", ch9: "per Amadeu, at 3 a.m. 9 Nov 1974 heard a boat in the channel, went to Amadeu's door, lay with him in the reeds in her good coat, walked down and confronted Duarte at the gate house at 4 a.m. (Duarte, what is this), was told to go home; her coat was ruined and she did not look at it; she and Lurdes watched each other's lamps for 25 years", ch10: "her own page (written Sunday night 10 Nov 1974 in the chapel at the table by the vestry): she held the lamp while Aurelio wrote the names; Monday 11 Nov Duarte came to her door in his good coat and told her she would not need to write about Saturday and that a woman alone on the fourth pan needs her neighbours, looking at her channel gate; she tore the page out that night and gave it into Aurelio's hands at his back door (Keep this dry; Not for me. For them); she put Sunday coins to the Luz every Sunday 1950-1999 (25, 20, 30 escudos, on feast days 30), none on 10 Nov 1974; wrote only levels and measures in the ledger so they would stand if the page were taken; greased the winch and oiled the lock every winter 1976-1998 (two lines a year on the back of the page) and hung the hasp on its nail with the tag; her last-winter note: The gate can be worked. It can be worked by one old woman; planned to take the box from the chapel after Mass on Sunday 21 Feb 1999 and carry the page down to the hall, crossing the day on her kitchen calendar; died the night/morning before" } }
  - { id: leonor, name: Leonor Faria, aliases: [Leonor], facts: { ch11: "Ines says her name aloud at the plaque, with her mother's mouth around the r", relation: Ines's mother, drowned: 9 November 1974, age at death: 38, resemblance: Ines looks like her around the mouth } }
  - { id: rui, name: Rui Matos, aliases: [Rui], facts: { age: 47, eyes: brown, hair: black going grey, ch11: "admits he stilled because he knew she kept a book (never saw inside) and a key in a tin, and that she went down the bank every winter at dusk with grease; in December a foreman saw him walk Benedita to the gate in a barrow and within a week Duarte put a new brass padlock on his shed and kept the only key; hollow in the rake was Graça's; took the plum-coloured clock home the day Benedita was buried (stopped at ten past seven) and hung a new tin one; asked for the hasp to be shown to no one fearing Duarte would learn the key was found; owes Duarte on demand by a note signed when Graça was sick two winters (hospital in Faro; Duarte lent unasked and paid for her grave stone), kept in the office safe, lease may end the day he is behind; copied the page twice at the cooperative office after hours with the caretaker's key; has a sister in Tavira; put the plum clock back on its nail beside the new one", ch12: "stands at the back wall by the door in the hall, cap in hands; hands out the two cooperative copies from the long envelope (to Lurdes and an old man) and a boy fetches more; his note is not called in because Lurdes, the old man and others stand surety; on Easter morning holds out the second rake to Ines and rakes beside her", status: widower of Graça, job: marnoto (salt worker), ledger: "never held or saw inside the black book; says he worked her pan nine years", work: "worked Benedita's pan in her last years, paid in salt and soup, kept it going after her death", dress: "rubber boots and a cap", face: weathered brown, ch4: "teaches Ines the raking stroke; stores salt in Duarte's green-door shed, pays by the year and a sack at Christmas, says Duarte never raised it in nine years and calls him a fair man; there is no other place to store", ch6: "carries the tea flask with a screw-on cup; says nothing was in the gate house and that Pires had the key, which the board never asked for; knew Ines had been at the gate already; reads the winch grease as not this winter nor last year but not twenty-five years old; reads the hasp as cut from inside by someone with a key; asks Ines to show it to no one (not Lurdes, Clara, the shop girl, the priest, anyone at Café Sol), citing his pan, his rented roof and the green-door shed, but says he does not know it all; takes off his cap; hung a new tin clock at the pan hut; had removed the net and crate from the landing post before the visit (net and crate gone)", ch8: "one of six bearers, back left, dark jacket too short at the wrist, shaved close and nicked at the jaw, at the third rope at the grave; comes to the yard pump at four with a bucket; tells Ines to light the lamp; does not come in; says he stays because Graça is buried by the south wall nearest the pan and carried water to Benedita's pan; from the bay tree corner he can see the roof of his hut; says if the pan goes to the company there will be a wire fence and a boy with a clipboard, if to Duarte he would be let work it a year or two then replaced by a younger man; says he is not asking her to keep the pan" } }
  - { id: graca, name: Graça Matos, aliases: [Graça], facts: { relation: Rui's late wife, died: 1996, ch11: "raked Benedita's pan beside her in the last years when Benedita's wrists failed, until the week she died; her hand wore the pale hollow in the rake shaft; sick two winters before death", ch8: "buried at the end of the south-wall row nearest the gate under a plain slab with a clay pot, empty; when well she came down before light every morning with two buckets of fresh pump water to Benedita's pan and hut, for tea and for the old woman's hands, in all weather, six years, and would not be stopped" } }
  - { id: aurelio, name: Father Aurelio Santos, aliases: [Father Aurelio, Padre Aurelio], facts: { age: 81, hair: white, priest of Alvor do Sal since 1961, ch5: "frail, sits in a chair by the window of the parish back room under a rug, cassock hanging loose, eyes milky at the rims, breath with a small catch; cared for by a woman in a black apron; was at the chapel till dawn 9-10 Nov 1974, counted eleven brought in on doors, wrote the names in the book of the dead; buried Benedita himself; says the flood was the Lord's will, not to be read like a ledger; warns Ines Don't dig, a soft place where the ground goes; prayed on it twenty-five years", ch7: "sends the sacristan for Ines after midnight; dressed in the cassock with one button wrong, in the chair by the closed shutters; says Benedita came to the back door at night about twenty-five years ago and gave him something she could not keep, which he will not name; he kept it and did not use it or destroy it; put it where people leave what they can spare, opened only by the council at Easter, counted and written down, for the roof and bread for the poor; admits he arranged this so another man's hands would open it; says Benedita wrote the sea down as if it owed her money; says he should have given it back to her; tells Ines not to let them say it was the Lord, the Lord was in the chapel and not at the gate; message for Benedita that he kept it dry; dies in the small hours, Ines holding his hand", ch8: "buried on the third morning after his death in the cemetery by the south wall near the corner under the bay tree; Mass said by a young priest from Faro with a cold; Duarte's eulogy says thirty-eight years (matches priest since 1961), he buried Duarte's father, sat four nights in his kitchen when Duarte's wife died, and stood in the chapel till morning on the night of the flood", ch10: "his half-sheet pinned to Benedita's page: after her death the sacristan told him the gate chain was cut and the old lock hung back; Duarte asked him twice since Christmas what the box holds, he said the roof and bread for the poor; sewed the page back into the box lining; calls himself a coward for twenty-five years; by Do not dig he meant the peace of the village; says he should have let her keep what she saw; wept when she gave him the page and promised to put it where no one will look" }, exit: { chapter: 7, how: dies of heart failure } }
  - { id: duarte, name: Duarte Mendes, aliases: [Duarte, Senhor Duarte], facts: { age: 66, eyes: pale blue, hair: silver, job: salt merchant, ch11: "at three at the pan with Jaime, jacket no tie; names the council seal on the press broken in three and says the coin was not touched; thumb runs along the rim of a cup; hands large, clean, nails pared, no calluses, pale ring band as wide as a matchstick on left third finger; raises offer to three times the price of the pan in cash on signing plus cancelling Rui's debts, for the pan and the page; lets slip he knew of a page from Aurelio in January (Benedita meant to put her page where he could not reach it) and says that is why he spoke to Nogueira; offer stands to Friday; next morning at the warehouse hears Ines's no, Sal do Sul unsaid, sees a copy, turns his missing ring place with his thumb; threatens the shed lease obliquely; sits on the cooperative board; per Clara lost his wife's ring and his own two-in-one ring the Monday after the flood, claimed he lost it in the water, has washed his hands hourly since and told the doctor it was the salt; did not look round when Clara named the page, washed his hands and said Your supper is on the stove", role: churchwarden of the chapel, build: "tall, face loose under the jaw", dress: "jacket, no tie", pan: "his pan is the third along the bank, next to Benedita's fourth", wants: "Benedita's pan settled before the village meeting; offered a sum a quarter above Nogueira's, paid on signature, valid to the end of March", project: "rebuild the old sluice at the Comporta Grande, needs cash", carried: "was one of six bearers at Benedita's funeral", home: "large two-storey tiled house in Alvor with a lemon tree in a tub", office: "glazed office above the warehouse floor", knew: "knew Benedita sixty years", ch5: "hosts supper for Ines (grilled sardines, rice, unlabelled red wine); says Benedita brought salt in a twist of paper at Easter; asks about her Lisbon flat; toasts the memory of the eleven, says he carried some; big clean soft hands, no calluses, pale band on left third finger where a ring was, thumb runs along the stem of his glass as if testing an edge; office at the back of the house", ch7: "arrives at the chapel at dawn two hours after Aurelio's death, hair combed wet, jacket, no tie, with a folded paper (council agreement) and a large ring of keys, a boy with a ladder behind him; says he had word at five; takes the keys from the three holders as temporary warden until a new priest is named; unlocks the chapel with the long black key with green ribbon and goes in", ch8: "speaks the eulogy in a black suit, standing on the step below the rail, silver hair dry and brushed back; the chapel goes quiet for him; says We are a village that keeps the door; his wife is dead and he has a daughter; by dusk has fixed a typed churchwarden's notice with four brass tacks on the chapel door closing it until Easter Sunday for repair of the roof and safekeeping of its contents, services at the parish church at Faro, sacraments by application to the Churchwarden, signed D. Mendes; had earlier warned Nogueira about the pan's books", ch9: "per Amadeu and Lurdes, opened the Comporta Grande at 4 a.m. 9 Nov 1974 (Amadeu's lock cut with a file, Amadeu's borrowed key), boat green with a cough; came home at dawn with wet boots (per Clara); visits Ines at three with a basket of lemons at the front door, no tie, silver hair combed, pale eyes mild; raises offer to a fifth above Nogueira's, in cash on signing at Figueira's into her own hand; mentions Rui's shed and lease as a courtesy that would not depend on who owns the next pan; hand large warm soft with pale ring band; wants an answer by Friday, Nogueira's deadline the thirty-first being Wednesday week; says he has pans of his own and wants it to stay in the village", ch10: "on the morning Aurelio died had the sacristan carry the donation box into the vestry press and tied the press doors with a cord sealed with his council red wax seal (tower and three waves) and a typed card Sealed by the Council. D. Mendes, Churchwarden, dated that morning; per Benedita's page, said on 9 Nov 1974 the Mendes pans were the low ones and the village would say it was the sea; on Monday 11 Nov 1974 came to Benedita's door in his good coat and told her she would not need to write about Saturday; asked Aurelio twice since Christmas what the box holds; per Ines, sent his man with a light to cut the gate chain and search the gate house before Benedita's burial", ch12: "sits at the Junta table in the black suit at the hall, hands on a folder; speaks ten minutes for rebuilding the old Comporta Grande in concrete with regional board funds, himself leading and advancing the first sum; says nothing as Ines reads and names him; says only to the folder Father Aurelio told me of a page; his thumb finds the pale band on his left third finger when the ring is laid before him; does not call in Rui's note; leaves the hall without his coat; the sluice proposal is struck from the vote" } }
  - { id: clara, name: Clara Mendes, aliases: [Clara], facts: { age: 41, eyes: brown, hair: red-brown, hair_detail: "cut short, white strands above one ear", relation: Duarte's daughter and Ines's childhood friend, ch11: "told her father at the house of the box, the page and his name; at dusk tells Ines she will not stand in the road; had known since the hall the night of the supper that the bag held something against her father (felt its weight, not tide tables); walked from the pan because she could not hear her father's name; saw Jaime Sousa leave the Mendes kitchen door with a lantern and her father's coat; will be sitting in the hall at the reading but will not say it there; her mother's ring was the one in two-and-one", home: "keeps her father's house since her mother died", chapel: "sacristan's helper: candles, linen, flowers, opens Saturdays for the cleaning women; holds one of three chapel keys", swept: "swept Benedita's kitchen and put the cloth on the dresser the Monday after the funeral", single: "no partner", letters: "Ines wrote her four (Ines says five) in twenty-three years", ch5: "invites Ines by note on a seed packet; wears a grey dress, hair damp, flour on wrist; touches the bag where the ledger is; at the toast says The eleven very low and holds Ines's eyes a moment too long", ch6: "grey cardigan; used to bring Ines bread at the pan and a twist of salt from Benedita; comes to the pan and tells Ines to leave the past alone (eleven people and their children live on it, it holds because nobody leans on it); calls Aurelio old and kind; after Ines accuses a man with a key and her father, says nothing and walks away; Ines knows she saw her with her hand on the bag the day before", ch8: "wears black, keeps a place for Ines and Lurdes on the third bench with her coat; at her father's eulogy her hand closes hard on a fold of cloth, knuckles white", ch9: "aged 16 in 1974; remembers her father coming home at dawn on Saturday 9 Nov by the back door in the half dark, boots wet to the knee, stood on newspaper in the passage, did not eat, went upstairs; has never heard him mention that day; brings tea with sugar and something in it in a flask; wears black and a man's old jacket; had told her father not to bring lemons; says he has not yet asked for her chapel key and thinks she would give it; refuses Ines the key (she would be giving him away), tells her to go home; a long black key with green ribbon is later found under a lump of salt on the pan table", ch10: "admits she put her key on the pan table under a piece of salt on purpose, so she could say she lost it; sits on the front bench in the dark chapel waiting, in a man's old jacket; asks Ines not to read the page to her (she will hear it with the others); learns it is her father's name; saw the sacristan carry the box under a cloth past the sacristy window that morning and washed the cups; lets Ines out by the vestry door and locks behind her with the other key; as a girl looked under every stone in the marsh with Ines at nine", ch12: "keeps a place on the third bench from the back for Ines; stands beside her as she reads; names Jaime Sousa before the hall as the man who went out of the Mendes kitchen door at night with a lantern and her father's coat over his arm, to cut the chain and search the gate house; after Duarte leaves says He did not even say supper" } }
  - { id: amadeu, name: Amadeu Pires, aliases: [Amadeu], facts: { age: 77, job: retired keeper of the Comporta Grande, gate-house: "held the gate house key while he kept the gate (per Rui)", ch5: "broad, old, broken-and-set-crooked nose, pale tea-brown eyes, blue jersey, low cap; mends a brown trammel net with a wooden needle on a crate by the landing stage below the gate house; kept the gate forty years, now a boy from the board comes monthly; says the gate opened on the ebb, shut on the flood; when asked who had the gate on 9 Nov 1974 he stands (one shoulder higher), says Tide's making (it was not; an hour of ebb left), walks off toward the village leaving the net; Ines half remembers his face from the chapel door that night", ch6: "Rui says Pires had the gate house key and the board never asked for it back; Rui thinks he has no key now or has had one made; his net and crate are gone from the landing post", ch9: "net back on the landing post, new or newly mended; touches the crossed seven on the hasp tag, tells Ines not here (they can see the landing from the second bank), to come to her kitchen after dark by the latch, not to send the boy; comes at nine in blue jersey buttoned to the throat, cap in hand, sits facing the lamp; says the lock was his, held the pin on the winch drum, one key worn on a string, cut with a file in a quarter of an hour; says Duarte borrowed his door key on the Thursday for the board survey; at 3 a.m. Saturday 9 Nov 1974 Benedita came to his door having heard a boat with engine cut and a pole; they lay in the reeds on the dry side an hour; at 4 a.m. he saw Duarte's face by a lantern open the door, work the winch, heard pawl and chain and the gate lift (on the ebb); Benedita stood up in her good coat and confronted Duarte, Amadeu stayed on his face in the wet; Duarte said the surge would go through the third and second pans, the Mendes pans were the low ones, the village would say it was the sea, Go home, Benedita; Amadeu did not shut the gate (pin cut, key in Duarte's pocket); Benedita never spoke to him of it in twenty-five years, only nodded in the lane; admits he said the tide was making at the Comporta Grande to put distance between them, fearing the village would ask what he had done; will say it again only in her kitchen, not in the hall; says she did not look at her ruined coat", ch12: "breaks his word and speaks in the hall: confirms the hours (three in the morning Benedita at his door, four the gate), that the winch pin was his lock, cut with a file, Duarte had his key from the Thursday for a survey; says he lay fifteen steps away and did not shut the gate and that the tide was not making; says he found a gold two-bands-in-one ring, man's and woman's joined, on the gate house floor against the winch block on the Monday after the flood, kept it in a tin, and lays it on Duarte's folder; blue jersey buttoned to the throat, cap crushed in fist, one shoulder higher" } }
  - { id: lurdes, name: Dona Lurdes Cardoso, aliases: [Lurdes, Dona Lurdes], facts: { age: 72, relation: Benedita's neighbour, ch11: "keeps the plaque clean (cloth on Saturdays) and sets marigolds for twenty-five years; Benedita came Sundays until her legs went; changed the flowers the morning Aurelio died and early on his funeral morning before the rain; watched the sacristan and Duarte from the porch corner that funeral morning; had seen two days before the sacristan carry the box from the pillar to the vestry press at Duarte's pointing; found Benedita at half past seven with bread, on her back, sheet drawn up, face at peace, lamp filled and trimmed and matches set by; told the notary only the hour; tells Ines she has Benedita's walk", eyes: pale, hair: "white, held with two grips", home: "yellow door two down from the corner, three doors from Benedita's", watches: "has watched the marsh every evening from a chair at her window since the flood", key: "held Benedita's house key since the winter before last", ch8: "wears a black camphor-smelling coat to the funeral, leans on Ines's arm, finds the missal with her thumb, tells Ines Go on, then at the gate; a light comes on in her window at dusk", ch9: "in 1974 aged 47, husband on the boats; from her window saw a small yellow lantern at the gate house at 4 a.m. 9 Nov and heard Duarte's green boat (it has a cough) engine cut then a pole; told no one, told herself it was the board; closed the eyes of Leonor, fourth door in the chapel; has watched the road to the gate and Benedita's lamp window for twenty-five years, neither woman ever drew a curtain; saw a light in the gate house three weeks before ch9 and told herself it was Pires (he walks differently); filled Benedita's lamp from her own can at dusk the first night after the funeral and struck three matches on the sill; kitchen smells of camphor and onions, blanket on knees; knew Ines would keep the lamp", ch12: "in the hall in the camphor coat stands with Amadeu: saw the small yellow lantern at four and heard the green boat; says she told no one and lacked Benedita's courage; says Aurelio told Duarte nothing but the roof and the bread for the poor (she carried his dinner his last year), so Duarte guessed the page; first to offer to stand surety for Rui's note (Put my name under his); lights her own window on Easter Eve after Ines lights the lamp" } }
  - { id: jaime, name: Jaime Sousa, aliases: [Jaime], facts: { role: "Duarte's foreman at the third pan, works the sheds", looks: "heavy young man with a clean cap", ch11: "came with Duarte to the pan at three and looked back once at the bend; per Clara is the man who cut the gate chain and carried a lantern from the Mendes kitchen door about three weeks before Benedita's burial, with Duarte's coat over his arm; saw Rui and Benedita at the gate in December", ch12: "in the hall among the third-pan foremen by the side door; named by Clara, goes the colour of tallow, does not rise to deny it, looks at his boots; moves his boots to let Duarte pass" } }
  - { id: figueira, name: Dr. Figueira, aliases: [the notary], facts: { job: notary in Faro, looks: "small man, grey suit, pen clipped in pocket", noted: "wrote down Benedita's wish that the lamp not be left empty; no legal force", ch4: "agrees by phone to move the signing to 3 April at ten, will tell Nogueira an inventory is still to be completed; says Benedita did not ask for things she did not mean", ch12: "waited at Faro until noon on Saturday 3 April for the signing; on Easter morning, at home, is told by phone Ines is not selling and will tell Senhor Nogueira" } }
  - { id: nogueira, name: Senhor Nogueira, aliases: [Nogueira], facts: { job: agent for the buyer, Sal do Sul Lda, age: 50, looks: "clean haircut, leather folder, green tie with gold salt-pyramid pin", from: "Lagos (per Duarte)", offer: "paid on signature to the notary's account; above Ines's own guess by a third; holds to the end of March, then the Lisbon board meets and the budget is spent", ch8: "telephones Ines after the funeral, voice smooth; Lagos has authorised a figure a tenth above the last; deadline 31 March (board meets 1 April, after the thirty-first the budget goes elsewhere); told the signing is postponed again; admits he asked about the pan's old books because Duarte Mendes warned him, some weeks before Benedita died, that old salinas keep old papers (claims, boundaries, a cousin in Brazil) and that a pan with a long book can spoil a sale if the wrong person reads it; claims no interest in the accounts; Ines tells him they are tide tables and salt weights; Ines concludes he suspects nothing" } }
  - { id: visiting-priest, name: the priest from Faro, aliases: [the young priest], facts: { role: "says Aurelio's funeral Mass in ch8", looks: "young man with a cold, reads quickly, blows his nose between readings" } }
  - { id: rosa, name: Rosa, aliases: [], facts: { role: "Duarte's office girl at the warehouse; makes the coffee" } }
  - { id: sacristan, name: the sacristan, aliases: [], facts: { relation: "Padre Aurelio's cousin", health: "deaf for ten years", keys: "holds the third chapel key", ch7: "small, stooped, long grey face, black coat, speaks loudly and reads lips; swept the chapel porch and rang the bell; fetches Ines after midnight; lights the white candle before the crucifix when Aurelio dies", ch10: "per Clara, carried the donation box across the chapel floor under a cloth at Duarte's word on the morning Aurelio died; per Aurelio's half-sheet, told him the gate chain had been cut" } }
  - { id: housekeeper, name: the housekeeper, aliases: [the woman, Senhora], facts: { role: "keeps Father Aurelio's parish house", dress: "black apron", ch7: "waits in the passage, looks at Ines's bag and says nothing; crosses herself and checks the priest's neck for a pulse when he dies" } }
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
  - { id: t-sale, title: "Ines means to sign the sale and leave by Easter", planted: 1, due: 12, paid: 12 }
  - { id: t-lamp, title: "Benedita's lamp in the kitchen window", planted: 1, due: 12, paid: 12 }
  - { id: t-lurdes, title: "Dona Lurdes, the neighbour who saw the gate house light that night", planted: 1, due: 9, paid: 9 }
  - { id: t-stub, title: "The salt ledger with one page torn out", planted: 2, due: 10, paid: 10 }
  - { id: t-water-record, title: "The ledger's sluice levels do not fit a storm surge", planted: 2, due: 4, paid: 4 }
  - { id: t-who-opened-gate, title: "Who opened the Comporta Grande gate on the afternoon of 9 November 1974, and why?", planted: 4, due: 10, paid: 10 }
  - { id: t-benedita-evening, title: "Where was Benedita on the evening of 9 November 1974, and why did she write only the Monday note?", planted: 4, due: 10, paid: 10 }
  - { id: t-rake-hand, title: "Whose hand wore the hollow in the rake shaft, and why is it not Benedita's or Rui's?", planted: 4, due: 11, paid: 11 }
  - { id: t-green-padlock, title: "Why did Duarte put a new brass padlock on the green-door shed that Rui rents, that winter?", planted: 4, due: 11, paid: 11 }
  - { id: t-gate-key, title: "The gate house key in Benedita's tin", planted: 2, due: 6, paid: 6 }
  - { id: t-duarte-offer, title: "Duarte offers to buy the pan himself, and quickly", planted: 3, due: 11, paid: 11 }
  - { id: t-meeting, title: "The village meeting before Easter on Duarte's plan to rebuild the old sluice", planted: 3, due: 12, paid: 12 }
  - { id: t-clara-key, title: "Clara's spare key to the chapel", planted: 3, due: 9, paid: 9 }
  - { id: t-lamp-wish, title: "Why did Benedita ask the notary that the lamp never be left empty?", planted: 3, due: 12, paid: 12 }
  - { id: t-nogueira-books, title: "Does Nogueira suspect something in the old books, given he asked if Ines thought he should see them?", planted: 3, due: 11, paid: 8 }
  - { id: t-amadeu, title: "Amadeu, the old gate keeper who will not talk", planted: 5, due: 9, paid: 9 }
  - { id: t-aurelio-warning, title: "What ground has Father Aurelio seen go, that he tells Ines not to dig?", planted: 5, due: 10, paid: 10 }
  - { id: t-pires-flight, title: "Why did Amadeu Pires walk away when asked who had the gate on 9 November 1974, and claim the tide was making when it was not?", planted: 5, due: 9, paid: 9 }
  - { id: t-duarte-hands, title: "Why does Duarte's thumb test the stem of his glass like an edge, and why do his scrubbed hands bear a pale ring band but no calluses?", planted: 5, due: 11, paid: 11 }
  - { id: t-clara-knows, title: "What does Clara know of the ledger, given she touched the bag where it lay and held Ines's eyes too long?", planted: 5, due: 11, paid: 11 }
  - { id: t-plaque-keeper, title: "Who keeps the memorial plaque clean and sets marigolds beneath it?", planted: 5, due: 11, paid: 11 }
  - { id: t-cut-hasp, title: "The cut padlock hasp tagged Nov 74 in the gate house", planted: 6, due: 10, paid: 10 }
  - { id: t-aurelio-words, title: "Father Aurelio's last words about where people leave what they can spare", planted: 7, due: 10, paid: 10 }
  - { id: t-box-seal, title: "The donation box is sealed and opened only by the council at Easter", planted: 7, due: 10, paid: 10 }
  - { id: t-leonor, title: "Ines has not visited her mother's name on the plaque", planted: 1, due: 11, paid: 11 }
  - { id: t-rui-lease, title: "Rui rents Duarte's storage and risks it by helping", planted: 4, due: 11, paid: 11 }
  - { id: t-lamp-oil, title: "Who filled the lamp with oil, and who set the three burnt matches in the sill?", planted: 1, due: 9, paid: 9 }
  - { id: t-benedita-death, title: "What did Lurdes see in Benedita's face that the notary did not?", planted: 1, due: 11, paid: 11 }
  - { id: t-calendar-cross, title: "Why did someone cross the twenty-first of February on Benedita's calendar?", planted: 1, due: 10, paid: 10 }
  - { id: t-lurdes-watch, title: "Who is Lurdes watching for from her window, and who is looking at the lamp?", planted: 1, due: 9, paid: 9 }
  - { id: t-nov10-entry, title: "Why does the 10 November 1974 entry read only 'Pan flooded', with no coins and a ruled line through the page?", planted: 2, due: 10, paid: 10 }
  - { id: t-rui-ledger, title: "What does Rui know about the ledger and the gate house, given he stilled and shortened his stroke when asked?", planted: 2, due: 11, paid: 11 }
  - { id: t-benedita-rule, title: "Why did Benedita let no one touch the ledger and call it the pan's memory?", planted: 2, due: 10, paid: 10 }
  - { id: t-winch-greased, title: "Who keeps the gate house winch greased and the padlock oiled, and who walks the flattened path to its door?", planted: 6, due: 10, paid: 10 }
  - { id: t-chain-cut, title: "Who cut the gate chain a few weeks ago and hung the old lock back on it to hide the cut?", planted: 6, due: 10, paid: 10 }
  - { id: t-rui-secret, title: "Why does Rui beg Ines to show the hasp to no one in the village, and what does he not know of it all?", planted: 6, due: 11, paid: 11 }
  - { id: t-clara-silence, title: "Why did Clara come to say leave it alone, and why did she go without a word when Ines accused her father?", planted: 6, due: 11, paid: 11 }
  - { id: t-ines-name, title: "Whose name did Ines write under the ringed question Who has a key?", planted: 6, due: 10, paid: 10 }
  - { id: t-new-clock, title: "Why has Rui hung a new tin clock at the pan hut?", planted: 6, due: 11, paid: 11 }
  - { id: t-duarte-keys, title: "Why did Duarte rush to take every chapel key within two hours of the priest's death, and what is he securing?", planted: 7, due: 10, paid: 10 }
  - { id: t-aurelio-kept, title: "What did Benedita give Father Aurelio at his back door, which he kept dry for twenty-five years?", planted: 7, due: 10, paid: 10 }
  - { id: t-benedita-saw, title: "What did Benedita see, that Aurelio says he should have let her keep?", planted: 7, due: 10, paid: 10 }
  - { id: t-duarte-warned, title: "Why did Duarte warn Nogueira, weeks before Benedita died, that a pan with a long book can spoil a sale?", planted: 8, due: 11, paid: 11 }
  - { id: t-box-removed, title: "Who took the donation box down from the chapel pillar before the funeral, and where is it now?", planted: 8, due: 10, paid: 10 }
  - { id: t-chapel-closed, title: "Why has Duarte closed the chapel until Easter for the safekeeping of its contents, and who now holds which key?", planted: 8, due: 10, paid: 10 }
  - { id: t-marigolds-changed, title: "Who changed the plaque's marigolds early on the funeral morning, before the rain?", planted: 8, due: 11, paid: 11 }
  - { id: t-sunday-margins, title: "The ledger's Sunday coin sums marked to the Luz", planted: 2, due: 10, paid: 10 }
  - { id: t-key-under-salt, title: "Who left the long black chapel key under the lump of salt on the pan table, Clara or someone else?", planted: 9, due: 10, paid: 10 }
  - { id: t-duarte-friday, title: "Will Ines answer Duarte's raised offer by Friday, and what is behind his veiled warning about Rui's lease?", planted: 9, due: 11, paid: 11 }
  - { id: t-gate-light-recent, title: "Who carried a light into the gate house three weeks before Benedita's funeral, and who is not Pires?", planted: 9, due: 10, paid: 10 }
  - { id: t-pires-hall, title: "Will Amadeu Pires repeat his account in the village hall, as he swears he will not?", planted: 9, due: 12, paid: 12 }
  - { id: t-duartes-man, title: "Who is the man of Duarte's who cut the gate chain and searched the gate house with a light?", planted: 10, due: 11, paid: 11 }
  - { id: t-broken-seal, title: "Will Duarte discover the council seal on the vestry press broken, and know someone has taken the page?", planted: 10, due: 12, paid: 11 }
  - { id: t-page-reading, title: "Will Benedita's page be read to the village, as Clara says she will hear it with the others, and who will stand with Ines when it is?", planted: 10, due: 12, paid: 12 }
  - { id: t-eleven-families, title: "Which of the eleven families agreed to call a man's choice weather, and who in the village knew?", planted: 10, due: 12, paid: 12 }
  - { id: t-duarte-ring, title: "Where is the ring Duarte lost in the water, when he was in the warehouse?", planted: 11, due: 12, paid: 12 }
  - { id: t-rui-note, title: "Will Duarte call in Rui's note held in the office safe, now that Ines has refused him?", planted: 11, due: 12, paid: 12 }
  - { id: t-jaime-sousa, title: "Will Jaime Sousa, who cut the chain on Duarte's coat and lantern, be made to answer for it?", planted: 11, due: 12, paid: 12 }
  - { id: t-aurelio-leak, title: "Did Father Aurelio really tell Duarte in January that Benedita meant to put her page out of his reach, or is Duarte guessing?", planted: 11, due: 12, paid: 12 }
  - { id: t-copies, title: "Where are the two cooperative copies of the page and the page itself hidden before the meeting on the third?", planted: 11, due: 12, paid: 12 }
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
  - { id: e-faro-offer, chapter: 3, at: "1999-03", event: "Thursday: Ines meets Dr. Figueira in Faro and hears Nogueira's offer, valid to the end of March" }
  - { id: e-duarte-offer, chapter: 3, at: "1999-03", event: "Same day: Duarte Mendes offers more at his warehouse, then Clara shows Ines the chapel key; Ines reads the meeting notice at Café Sol" }
  - { id: e-ledger-9-nov-clock, chapter: 4, at: "1974-11-09 19:10", event: "Per the ledger's 11 November note, the water reaches the hut shelf and stops the clock at 7.10 pm, over two hours before the sea reaches the gate", flashback: true }
  - { id: e-surge-over-sill, chapter: 4, at: "1974-11-09 20:40", event: "Per the official report, the sea comes over the sluice sill; the crest follows at a quarter before ten", flashback: true }
  - { id: e-ledger-11-nov, chapter: 4, at: "1974-11-11", event: "Monday entry in Benedita's pressed pencil: Hut: water to the shelf. Clock stopped 7.10. Mud line on the post 19 dm over the notch. Board gone.", flashback: true }
  - { id: e-ines-works-pan, chapter: 4, at: "1999-03", event: "Ines rakes the clay floor with Rui, then works out from the ledger that the channel rose before the sea: the gate was open; she postpones the signing by a week" }
  - { id: e-signing-moved, chapter: 4, at: "1999-03", event: "In March Ines asks Dr. Figueira to move the signing; it is reset for 3 April at ten in the morning; Nogueira's offer lapses after the 31st" }
  - { id: e-aurelio-1974, chapter: 5, at: "1974-11-10", event: "Father Aurelio at the chapel till dawn; eleven drowned brought in on doors; names written in the book of the dead", flashback: true }
  - { id: e-ines-aurelio, chapter: 5, at: "1999-03", event: "Ines visits Father Aurelio, who deflects and tells her not to dig; she reads the plaque but not her mother's name; Amadeu Pires walks off when asked who had the gate in 1974" }
  - { id: e-mendes-supper, chapter: 5, at: "1999-03", event: "Supper at the Mendes house; Duarte toasts the eleven; Ines sets the lamp in the window facing out" }
  - { id: e-hasp-cut-1974, chapter: 6, at: "1974-11", event: "Per the tag Nov 74 in Benedita's hand, a padlock hasp is cut from inside the gate house and later hung on a nail by Benedita or someone for her", flashback: true }
  - { id: e-gate-house-opened, chapter: 6, at: "1999-03", event: "Ines and Rui open the gate house: oiled lock, greased winch, chain cut a few weeks ago, hasp tagged Nov 74 on a nail" }
  - { id: e-clara-warns, chapter: 6, at: "1999-03", event: "Same day: Clara tells Ines at the pan to leave the past alone; Ines says the gate was opened on purpose by a man with a key; Clara leaves in silence" }
  - { id: e-benedita-gift-aurelio, chapter: 7, at: "1974-12", event: "Per Aurelio, some time after the flood (about twenty-five years ago) Benedita brings him at night at the back door something she cannot keep; he hides it where people leave what they can spare", flashback: true }
  - { id: e-aurelio-dies, chapter: 7, at: "1999-03", event: "After midnight the sacristan fetches Ines to Father Aurelio, who speaks of what he kept and dies in the small hours" }
  - { id: e-duarte-takes-keys, chapter: 7, at: "1999-03", event: "At dawn, two hours after the death, Duarte arrives at the chapel with a council paper, takes the keys as temporary warden and opens the chapel" }
  - { id: e-aurelio-funeral, chapter: 8, at: "1999-03", event: "Third morning after his death Aurelio is buried at the chapel's south wall; Duarte gives the eulogy; the donation box is found gone from the pillar" }
  - { id: e-nogueira-call, chapter: 8, at: "1999-03", event: "After the funeral Nogueira telephones with a higher offer, deadline 31 March; reveals Duarte warned him about the pan's books weeks before Benedita died" }
  - { id: e-rui-graca, chapter: 8, at: "1999-03", event: "At four Rui tells Ines why he stays: Graça, buried by the south wall, carried water to the pan six years" }
  - { id: e-chapel-closed, chapter: 8, at: "1999-03", event: "At dusk Ines finds the chapel locked with Duarte's notice closing it until Easter Sunday" }
  - { id: e-borrowed-key-1974, chapter: 9, at: "1974-11-07", event: "Thursday: Duarte Mendes borrows Amadeu Pires's door key for a supposed board survey of the gate", flashback: true }
  - { id: e-benedita-wakes-amadeu, chapter: 9, at: "1974-11-09 03:00", event: "Benedita hears a boat in the channel and comes to Amadeu's door; they go down the bank path and lie in the reeds an hour", flashback: true }
  - { id: e-lurdes-sees-light, chapter: 9, at: "1974-11-09 04:00", event: "Lurdes sees the lantern in the gate house and hears Duarte's green boat from her window", flashback: true }
  - { id: e-duarte-opens-gate, chapter: 9, at: "1974-11-09 04:01", event: "Duarte opens the gate house, files the winch lock, works the winch and lifts the gate on the ebb; Benedita confronts him and is told to go home", flashback: true }
  - { id: e-duarte-wet-boots, chapter: 9, at: "1974-11-09 06:00", event: "Duarte comes home at dawn with boots wet to the knee (per Clara aged sixteen)", flashback: true }
  - { id: e-pires-confesses, chapter: 9, at: "1999-03", event: "Ines shows Amadeu the hasp on the landing; that night in her kitchen he tells her he and Benedita watched Duarte open the gate and admits his lie at the Comporta Grande" }
  - { id: e-lurdes-lamp, chapter: 9, at: "1999-03", event: "Next morning Lurdes tells Ines what she saw in 1974 and that she filled the lamp and struck the three matches the first night after the funeral" }
  - { id: e-duarte-raises-offer, chapter: 9, at: "1999-03", event: "Same day at three Duarte visits with lemons, raises his offer to a fifth above Nogueira's, mentions Rui's lease, asks for an answer by Friday" }
  - { id: e-clara-key, chapter: 9, at: "1999-03", event: "At dusk Clara tells of her father's wet boots and refuses the chapel key; Ines later finds the key under a lump of salt on the pan table" }
  - { id: e-benedita-writes-page, chapter: 10, at: "1974-11-10 23:00", event: "Sunday night Benedita writes her account of Saturday 9 November at the table by the vestry in the chapel, after holding the lamp for Aurelio while he wrote the names", flashback: true }
  - { id: e-duarte-visits-benedita, chapter: 10, at: "1974-11-11", event: "Monday Duarte comes to Benedita's door in his good coat and tells her she will not need to write about Saturday; that night she tears out the page and gives it to Father Aurelio at his back door", flashback: true }
  - { id: e-winch-winters, chapter: 10, at: "1976", event: "From the winter of 1976 to 1998 Benedita greases the winch and oils the gate house lock every winter, noting it on the back of the page", flashback: true }
  - { id: e-benedita-plans-box, chapter: 10, at: "1999-02-14", event: "Benedita writes a slip, Sunday 21st after Mass I will go to the box myself, and crosses 21 February on her kitchen calendar", flashback: true }
  - { id: e-duarte-seals-box, chapter: 10, at: "1999-03", event: "Morning of Aurelio's death: Duarte has the sacristan carry the donation box into the vestry press and seals it with cord and council wax", flashback: true }
  - { id: e-ines-opens-box, chapter: 10, at: "1999-03", event: "Eleven at night Ines enters the chapel with Clara's key, breaks the council seal, and finds Benedita's torn page sewn into the box lining; Clara lets her out by the vestry door" }
  - { id: e-duarte-ring-lost, chapter: 11, at: "1974-11-11", event: "Per Clara, the Monday after the flood Duarte is no longer wearing his ring and says he lost it in the water", flashback: true }
  - { id: e-rui-padlock, chapter: 11, at: "1998-12", event: "In December Rui walks Benedita to the gate in a barrow; Duarte's foreman sees; within a week the brass padlock goes on Rui's shed", flashback: true }
  - { id: e-jaime-lantern, chapter: 11, at: "1999-02-23", event: "Per Clara, the night before Benedita's burial, Jaime Sousa leaves the Mendes kitchen door with a lantern and Duarte's coat on his arm", flashback: true }
  - { id: e-rui-tells, chapter: 11, at: "1999-03-25", event: "Thursday dawn: Rui tells Ines what he knew; Ines tells him she has the page" }
  - { id: e-duarte-raises-again, chapter: 11, at: "1999-03-25 15:00", event: "Thursday at three Duarte comes to the pan with Jaime, names the broken seal, offers three times the price and cancels Rui's debts for pan and page; Ines refuses" }
  - { id: e-page-copied, chapter: 11, at: "1999-03-25 21:00", event: "Thursday dusk Clara reports she told her father; Rui returns at nine with two copies from the cooperative office" }
  - { id: e-plaque-leonor, chapter: 11, at: "1999-03-26", event: "Friday first light Ines says her mother's name at the plaque; Lurdes tells her about the marigolds, the box and Benedita's face" }
  - { id: e-ines-answers, chapter: 11, at: "1999-03-26", event: "Friday before ten Ines refuses Duarte at the warehouse and shows him a copy; Rui tells her about the note" }
  - { id: e-ring-found, chapter: 12, at: "1974-11-11", event: "Per Amadeu, the Monday after the flood he finds Duarte's two-in-one gold ring on the gate house floor against the winch block and keeps it in a tin", flashback: true }
  - { id: e-signing-missed, chapter: 12, at: "1999-04-03 10:00", event: "The set hour of the signing in Faro passes with Ines at the pan" }
  - { id: e-village-meeting, chapter: 12, at: "1999-04-03 18:00", event: "The village meeting at the hall: Ines reads the page and names Duarte; Amadeu, Lurdes and Clara speak; the village says it knew; Rui hands out the copies; surety for Rui's note; Duarte leaves; the sluice proposal is struck" }
  - { id: e-easter-eve-lamp, chapter: 12, at: "1999-04-03 20:00", event: "Easter Eve at dusk Ines lights Benedita's lamp and understands the wish; Lurdes lights her window" }
  - { id: e-easter, chapter: 12, at: "1999-04-04", event: "Easter Sunday: Ines telephones Dr. Figueira that she will not sell and will not return to Lisbon, then rakes the first salt with Rui" }
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/bible'
cat > 'books/the-salt-ledger/bible/world.yaml' <<'SIR_BOOK_EOF'
# Places, objects, institutions.
entries:
  - { id: alvor-do-sal, name: Alvor do Sal, kind: place, note: "fictional salt-marsh village on the Algarve coast" }
  - { id: salina-faria, name: the Faria salina, kind: place, note: "Benedita's salt pan, which Ines means to sell" }
  - { id: comporta-grande, name: the Comporta Grande, kind: place, note: "the main sluice gate between the sea channel and the village marsh" }
  - { id: casa-da-comporta, name: the gate house, kind: place, note: "small stone hut by the Comporta Grande where the keeper kept his tools; its key is in Benedita's tin (black hand-forged iron, hand-long, twine and buff luggage tag reading Comporta); in Ines's childhood padlocked with nailed shutters; Rui says the shutters are still nailed and nothing is in it" }
  - { id: capela-da-luz, name: the Chapel of Nossa Senhora da Luz, kind: place, note: "village chapel; its donation box is opened by the parish council at Easter; on the morning of ch5 its door stands open with a bucket and wet cloth on the step because someone is cleaning" }
  - { id: casa-paroquial, name: the parish house, kind: place, note: "Father Aurelio's home beside the chapel; low, whitewashed, blue door, worn step; back room with bed, table, crucifix, chair by the window onto a sunny yard wall" }
  - { id: armazem-mendes, name: the Mendes warehouse, kind: place, note: "Duarte's salt warehouse and office" }
  - { id: salao-da-junta, name: the village hall, kind: place, note: "where the village meeting is held" }
  - { id: cafe-sol, name: Café Sol, kind: place, note: "the village café" }
  - { id: casa-benedita, name: Benedita's house, kind: place, note: "faded-yellow house three doors from Lurdes's, fig tree on the side wall, kitchen window over the sink faces the marsh, yard with a pump that must be struck on the left; passage clock stopped at twenty to eight" }
  - { id: casa-lurdes, name: Lurdes's house, kind: place, note: "yellow door, loose front step, lemon oilcloth on the table, chair with flat cushion square to the window" }
  - { id: pan-fourth, name: Benedita's pan, kind: place, note: "fourth pan along the bank; gatepost of ship's timber leans east; clay bank freshly mended, channel gate oiled" }
  - { id: chapel-key, name: the chapel key, kind: object, note: "long black iron key with a loop of faded green ribbon through the bow; three exist, held by Clara, Padre Aurelio and the sacristan; Clara shows hers to Ines and offers her access any time" }
  - { id: notice-meeting, name: the meeting notice, kind: object, note: "typed notice on the Café Sol door, four red drawing pins: village meeting Saturday 3 April, six in the evening, village hall, to hear and vote on Duarte Mendes's proposal to rebuild the old sluice at the Comporta Grande with regional board funds; one person per household; signed The Junta; Padre Aurelio will say the blessing (blue ink)" }
  - { id: pan-third, name: Duarte's pan, kind: place, note: "third pan along the bank, next to Benedita's fourth; Duarte says the fourth gives the way through to the sluice" }
  - { id: pan-hut, name: the pan hut, kind: place, note: "Rui's hut at the pan; tin alarm clock (plum-coloured face) hung on a nail over the shelf in Ines's childhood, stopped by water 9 Nov 1974 at 7.10; measuring board with notches burned in by hot nail, gone after the flood; mud line on the post 19 dm over the notch, the notch level with the shelf; Rui keeps a tea flask on a nail on the wall" }
  - { id: duarte-sheds, name: Duarte's sheds, kind: place, note: "big shed at the end of the third pan (bagged salt under tar paper, a boy dragging pallets); small shed with a green door behind Rui's hut, new brass padlock; Rui stores salt there in wet months, pays Duarte by the year plus a sack at Christmas, same for nine years" }
  - { id: salt-rake, name: the rake, kind: object, note: "long rake with a flat wooden head as wide as a door; shaft black with palms, a pale smooth hollow worn by another hand; used to level the clay floor of the beds before the flor de sal in May" }
  - { id: faro,name: Faro, kind: place, note: "town where the notary has his office" }
  - { id: ledger, name: the salt ledger, kind: object, note: "Benedita's tide-and-salt book, 1950 to 1999; one page missing from November 1974; black cloth cover gone grey, spine mended with brown tape, no title, size of a hymnal but thicker; found at the bottom of the dresser's right-hand drawer; columns: date, tide (hour, decimetres), Comporta (sluice opening and supply-channel level), weather, salt in kilos with F or G; a D marks every Sunday with a coin sum to the Luz in the margin; stub of the torn page between 8 and 10 November 1974; Ines carries it wrapped in a blue-striped tea towel in a cloth shoulder bag" }
  - { id: biscuit-tin, name: the biscuit tin, kind: object, note: "square Christmas tin, lid printed with a coach and four in red and gold; held buttons, a thimble, a grey ribbon on a card, a medal of the Virgin on a broken chain, and the gate house key; lay beneath the ledger in the dresser drawer" }
  - { id: dresser, name: the kitchen dresser, kind: object, note: "dark wood against the back kitchen wall, two doors below, open shelves above with white plates rimmed blue; right drawer sticks and held receipts, mended spectacles, a 1971 parish card for the Feast of the Luz, the ledger and the tin" }
  - { id: torn-page, name: the torn page, kind: object, note: "Benedita's entry for 9 November 1974, in her hand, naming Duarte" }
  - { id: lamp, name: Benedita's lamp, kind: object, note: "oil lamp she kept in the kitchen window every night; brass foot, green glass bowl, clear chimney; found with a finger of oil, wick turned down, three burnt matches in the sill; Ines relights it on her first night" }
  - { id: donation-box, name: the donation box, kind: object, note: "iron-bound wooden box in the chapel; its cloth lining hides the page" }
  - { id: memorial-plaque, name: the memorial plaque, kind: object, note: "pale limestone slab the size of a table-top on the chapel's outer wall right of the porch, four iron pins; top line 9 November 1974. The sea took them.; names in two columns in plain capitals; eleven names, Leonor Faria last on the right column above a jam jar of marigolds; kept clean by someone" }
  - { id: casa-mendes, name: the Mendes house, kind: place, note: "corner of the square, two storeys blue and white tile, lemon tree in a tub by the door; long warm dining room with sideboard of silver-framed photographs and a ticking clock; Duarte's office at the back" }
  - { id: gate-landing, name: the landing stage at the Comporta Grande, kind: place, note: "plank landing below the gate house on the dry side of the bank, green planks, post where Pires pegs his net; gate grey and square with wheel and iron stanchions; gate house shuttered with weeds at its door; reached by the bank path a mile from the end of the lower road" }
  - { id: pires-net, name: Pires's net, kind: object, note: "heavy brown trammel pegged to the landing post, wooden needle left threaded in the last knot" }
  - { id: gate-house-interior, name: the gate house interior, kind: place, note: "ch6: stone hut, tile roof, one low door of silvered grey planks, one nailed-shut window; nettles at the step and a flattened line through the weeds to the door; black rusted padlock on a hasp, freshly oiled, opened by Benedita's key; inside one dry room no longer than a boat, smelling of oil, dust and cold pipe; empty bench, coil of rope on a peg, iron winch (drum, crank, ratchet, pawl) bolted to a stone block under the window, greased within a year or two, chain through a slot in the wall to the gate; Ines hung the padlock back on the hasp, shackle left open a hair" }
  - { id: gate-chain-lock, name: the chain lock, kind: object, note: "old black iron box lock with a hasp closed over two links of the gate chain; chain cut on the near side of it a few weeks ago, bright iron and a curl of filings on the stone; the lock still hangs closed to hide the cut" }
  - { id: cut-hasp, name: the cut hasp, kind: object, note: "hand-long bent iron staple end of a small hatch/gate/box padlock hasp, screw-plate with two broken screws, bar cut square with burr pushed toward the plate (cut from inside, per Rui), not from the gate house door; hung on a nail in the stone joint by the door at shoulder height; paper tag gone tea-coloured, tied with fine string, pencil Nov 74 in Benedita's upright hand, crossed sevens; blank on the back; Ines took it, wrapped in the tea towel in her bag with the ledger and key" }
  - { id: pan-hut-new-clock, name: Rui's new tin clock, kind: object, note: "ch6: a new tin clock Rui has hung on a nail behind the pan hut, ticking; Ines had not noticed it before" }
  - { id: aurelio-deathroom, name: the parish house back room at night, kind: place, note: "ch7: small stove, crucifix over the table, bed made and unslept in, rug folded on its foot, low wooden stool by the stove; shutters closed; short white candle in a saucer lit by the sacristan at the priest's death" }
  - { id: donation-box-location, name: the donation box (as Aurelio describes it), kind: object, note: "ch7: Aurelio hid what Benedita gave him where people leave what they can spare (widow's coin, fisherman's tithe); opened only by the parish council at Easter, counted, written down; proceeds go to the roof and bread for the poor; Ines pictures a small wooden box with a slot in its lid by a pillar near the chapel door" }
  - { id: chapel-interior, name: the chapel interior, kind: place, note: "ch8: small, low roof, benches close together, smells of wax and wet wool; pillar by the door where the donation box hung: now only a nail at hand height and a paler square of plaster the size of a loaf, the box taken down by someone; Clara kept a place on the third bench" }
  - { id: chapel-notice, name: the churchwarden's notice, kind: object, note: "ch8: typed sheet fixed above the chapel keyhole with four brass tacks: By order of the Churchwarden the Chapel of Nossa Senhora da Luz is closed to the public until Easter Sunday, for repair of the roof and for the safekeeping of its contents; services at the parish church at Faro by arrangement; persons needing sacraments apply to the Churchwarden; signed D. Mendes" }
  - { id: cemetery, name: the village cemetery, kind: place, note: "ch8: by the chapel's south wall; Aurelio buried near the corner under the bay tree; row of small stones and jam-jar flowers along the wall; Graça's plain slab with an empty clay pot at the end nearest the gate; from the corner the roof of Rui's hut is visible along the bank" }
  - { id: amadeu-winch-lock, name: Amadeu's winch-drum lock, kind: object, note: "ch9: the lock whose hasp is the tagged Nov 74 hasp; held the pin on the winch drum so only the keeper could turn it; one key, worn by Amadeu on a string; cut from inside with a file in a quarter of an hour by Duarte Mendes at 4 a.m. 9 Nov 1974" }
  - { id: duarte-boat, name: Duarte's green boat, kind: object, note: "ch9: small green boat with a cough in the engine, poled with engine cut into the channel to the gate house on the night of 8-9 Nov 1974 (per Lurdes and Benedita)" }
  - { id: gate-lantern, name: the gate house lantern, kind: object, note: "ch9: small yellow lantern on the gate house floor behind the shutter at 4 a.m. 9 Nov 1974, seen by Amadeu and Benedita from the reeds and by Lurdes from her window; Lurdes also saw a light there three weeks before ch9" }
  - { id: lemon-basket, name: the basket of lemons, kind: object, note: "ch9: Duarte's gift from the tub tree, set on Ines's dresser" }
  - { id: pan-table, name: the pan table, kind: object, note: "ch9: table by Rui's hut where raked salt is heaped in grey cones to drain; Clara's chapel key found under a fist-sized lump of grey salt in the middle of the boards" }
  - { id: vestry, name: the vestry, kind: place, note: "ch10: behind the altar through a low curtained door; room the size of a wardrobe with a surplice on a peg, stack of linen, a linen chest, a vestry table, a dark wood press with two doors; a back door leads to the sacristy yard; the sacristy window looks on the chapel floor" }
  - { id: vestry-press, name: the vestry press, kind: object, note: "ch10: dark wood press with two doors; Duarte had a cord tied from handle to handle and sealed in red wax; the donation box stands on its lower shelf; Ines broke the wax in three and re-closed the cord slack" }
  - { id: council-seal, name: the council seal, kind: object, note: "ch10: red wax seal on the press cord, small round device of a tower and three waves; card tied to cord typed Sealed by the Council. D. Mendes, Churchwarden, with an ink date of the morning Father Aurelio died; now broken in three pieces on the press floor" }
  - { id: donation-box-contents, name: the donation box (as found), kind: object, note: "ch10: size of a bread bin, iron-bound at the corners, black with handling, slot as narrow as a razor, wire twisted through the hasp; heavy with copper and nickel coin and a few soft notes; lined in green card-table cloth tacked with brass studs, grey where hands reached; Benedita's torn page is sewn into the lining at the left under the lid edge; Ines unpicked the waxed stitches and pressed the lining back; box returned to the press shelf" }
  - { id: benedita-page, name: Benedita's torn page (as found), kind: object, note: "ch10: thin paper ruled in faint blue, ragged tear that fits the ledger stub (curl in the corner, tail of a letter on the stub, stroke of a 9 on the page), folded in four; headed Saturday 9 November 1974, written Sunday night in the chapel; her first-person account naming Duarte Mendes as opening the Comporta Grande gate at 4 a.m. on the ebb; reverse side has a column of yearly entries 1976-1998 (Winch greased. Lock oiled.) in different pens and her last note; pinned to it Aurelio's blue-ink half-sheet and a pencil slip dated Sunday 21st; Ines took the page" }
  - { id: lantern-torch, name: the torch from Benedita's drawer, kind: object, note: "ch10: Ines's torch, used in the chapel night visit" }
  - { id: cooperative-office, name: the cooperative office, kind: place, note: "ch11: has a machine that copies paper; Rui copied the page twice there after hours with the caretaker's key; its stamp is on the envelope flap; Duarte sits on its board" }
  - { id: rui-note, name: Rui's note to Duarte, kind: object, note: "ch11: signed note for the loan for Graça's hospital in Faro; payable on demand, lease may end the day he is behind; kept in the safe at Duarte's office" }
  - { id: page-copies, name: the copies of the page, kind: object, note: "ch11: two copies of Benedita's page in a long envelope with the cooperative stamp; Ines shows one sheet to Duarte at the warehouse and takes the envelope back; the page itself is in a place Duarte has not thought of" }
  - { id: plum-clock, name: the plum-coloured clock, kind: object, note: "ch11: Benedita's old tin clock, stopped at ten past seven; Rui took it home the day she was buried and has put it back on its own nail beside the new one on the hut shelf" }
  - { id: green-door-padlock, name: the brass padlock on the green door, kind: object, note: "ch11: fitted in December after Duarte's foreman saw Rui walk Benedita to the gate in a barrow; replaced the old lock; Duarte holds the only key" }
  - { id: duarte-ring, name: Duarte's ring, kind: object, note: "ch12: thick gold ring, two bands in one, a man's and a woman's joined; found by Amadeu on the gate house floor against the winch block the Monday after the flood, kept in a tin; laid on Duarte's folder at the hall on 3 April 1999 and left lying on the table when Duarte walks out" }
  - { id: hall-ch12, name: the village hall (as seen), kind: place, note: "ch12: behind the square; long room, tiled floor, benches, table on a low platform for the Junta, ceiling fan, coat pegs by the door, side door where the third-pan foremen stand; meeting on Saturday 3 April 1999 at six, one person per household" }
  - { id: lamp-meaning, name: the lamp's meaning, kind: object, note: "ch12: Benedita lit the lamp at dusk every day; after 1974 it meant I was there, I saw, I am awake, and Keep it lit for the night they opened the gate; Ines lights it on Easter Eve" }
  - { id: sal-do-sul, name: Sal do Sul Lda, kind: institution, note: "the company that offers to buy the Faria salina; has taken three pans along the coast in two years; head office in Lagos (per Duarte)" }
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
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-04.md' <<'SIR_BOOK_EOF'
# Chapter 4 — The water record

Rui was at the pan before her, as she had known he would be. The sun had barely cleared the dunes. The salt flats lay flat and pink under it, and the air smelled of mud and cold iron.

She had put on her grandmother's rubber boots, a size too large, over two pairs of socks. Inside the left one a spider had left a grey thread from heel to ankle, and she broke it with a finger.

"You came," Rui said.

"The sale is not signed. The pan is still mine to look after."

He considered this and seemed to find it sound. He went to the hut and came back with a rake, the long kind with a flat wooden head as wide as a door, and put it in her hands. The shaft was black with years of palms. In one place it had worn pale and smooth, a hollow the shape of a grip, and she saw that her hands did not fit it. They had been made for another hand.

"It is not for the flower yet," he said. "That is May. Now it is the floor."

"The floor."

"Clay. If the floor is not flat the water lies deep in one place and thin in another, and the salt comes uneven. Come."

He walked her out onto the bank between the beds. Water stood in the nearest one, a finger deep, brown and perfectly still. He stepped down into it and the clay took his boots with a sound like a kiss. She stepped down after him. The cold came through two pairs of socks at once.

He showed her the stroke. The head of the rake laid flat, drawn toward the body, not lifted, so that it pushed the high spots into the low ones and left a skin of smooth mud behind. He did it three times along a strip no wider than her arm. Behind the head the water came together again and shone.

"Slowly," he said. "If you hurry the clay wrinkles."

She tried. The rake caught and stuck and the clay came up in a lump on the head. Rui took it from her, cleared it with the side of his hand, and gave it back without a word.

She tried again. The second time it went more evenly, and the third. After a dozen strokes her shoulders had found the weight and her feet had learned to feel for the firm place under the soft. It was like reading a long record from a gauge, she thought. At first the figures were noise. Then you saw that they leaned.

They worked down the bed in silence, side by side, a rake's length apart. A heron stood on the next bank, thin and grey, and did not move.

By the time the sun was fully up she was warm to the elbows. Her palms had begun to speak. She turned them over, and across the base of each finger a red line had risen where the shaft sat.

"It will blister," Rui said. "Then it will harden. In a fortnight you won't feel it."



They stopped at the end of the bed and stood on the bank with the rakes upright beside them. Rui took a flask from the hut wall and poured tea into the cap and held it out to her first. It was black and very sweet.

"Whose is the shed?" she asked. She nodded toward the long low building at the end of the third pan, where bagged salt was stacked under a roof of tar paper, and a door stood open and a boy was dragging a pallet in. "The big one. At the end of the row."

"That one is Duarte's."

"And the little one, behind your hut. With the green door."

"Also Duarte's." Rui drank. "I keep the salt there, in the wet months. After the harvest. Benedita kept hers there too, when she needed. I pay him by the year. A little, and a sack at Christmas." He said it the way he might have said the tide was making. "He never raised it. Nine years the same."

She looked at the green door. A padlock hung from it, new, with the bright brass of a thing that had been bought that winter.

"And if he did raise it?"

"Then I would find another place." He tipped the last of the tea onto the clay. "There is not another place."

She did not say anything. He screwed the cap back on the flask and put it on its nail, and she watched his hands do it, the same gestures as the day before, as easy as breathing. When he turned round his face was brown and creased and closed.

"He is a fair man, Duarte," Rui said. "Come. The other beds."

They did two more beds before noon. She stopped counting strokes. When the church bell sounded noon she found that she had not looked once toward the sea wall, and that it had been there the whole time like a word on the tip of the tongue. The gate could wait for her until she knew what to look for.

She walked back along the bank with the rake over her shoulder, to leave it by the hut. At the green door she did not stop. But she noticed the padlock, and the new brass of it, and she noticed that she had noticed.

---

The kitchen was cold, and she lit the range and put the kettle on and sat with her boots off and her feet on the iron rail, and watched the water in the kettle begin to move.

She ate bread and cheese standing up. She cleared the oilcloth. She took the ledger out of its bag and put it on the table, and beside it the notebook, and the pencil, and a ruler she had found in the dresser drawer, with the inches worn off one edge.

She was not looking for a conclusion. She was looking for a record: figures made on the spot by a person with nothing to gain from them, the best material there was. If the figures said one thing she would write that. If they said another she would write that.

She began at the fourth of October and went forward.

The columns were as she had seen them. The date. Tide, gate, channel level, weather, salt. She copied them into the notebook, a week at a time, in her own small square hand, one line to a day, leaving the margins empty.

Her grandmother had not skipped. The numbers came morning and evening, in the same upright pencil. The figures for the supply channel were taken at the hut, at a board with marks on it, which Ines remembered from childhood as a plank with notches burned in by a hot nail.

She worked slowly. After an hour she had five weeks copied. She laid her ruler across the page and ran her finger down the supply channel column and began to see the habits of the place.

When the gate was shut, the channel sat low and quiet. Six decimetres, seven, a little more after rain. When the gate was open on the ebb, it drained, and sank to three or four. When, once or twice in the month, the gate was left open through the first of the flood, to let a pan fill, the channel climbed after the sea like a dog after a cart, an hour behind it, and always a little short.

That was the lag. It was one hour and some minutes, steady across five weeks, in all weathers. She wrote it down. *Channel follows sea, gate open: lag about 1h10. Gate shut: no rise above 8 dm.* She underlined the last half of it.

Then she turned to November.

The third was as she remembered. Wind south-west, rain by evening, the gate shut on the flood at six, as it ought, and the channel at seven decimetres and steady. The Sunday sum in the margin. Rain on each day after. The eighth. She copied the eighth with care. A Friday. Wind rising. High water at five past nine in the evening, thirty-six decimetres. Gate open on the ebb, shut on the flood at ten to seven. Channel at six and a half, at evening, with the gate shut. Salt, ninety kilos, G.

And then the stub, and the tenth.

She turned past the stub to the tenth and held the page down with her ruler. *Sluice —. Salt —. Pan flooded.* She read the tide column on that page, for which her grandmother had had no reason to leave a dash. High water at twenty to eleven at night, thirty-seven decimetres. That made the ninth, between them, a high water of ten to ten, a little before, as she had remembered. It checked.

The tenth had a dash where the sluice should have been. But the eleventh did not.

She had read it the first morning and not understood what she had read. Her eye had gone past it, down to the salt and the dashes, hunting the missing day. It was a Monday and it was written small, squeezed into the width of the line and carried over into the margin. Her grandmother's pencil had pressed hard. In places it had gone through the paper.

*Hut: water to the shelf. Clock stopped 7.10. Mud line on the post 19 dm over the notch. Board gone.*

Ines read it twice, and then she stood up and went to the sink and ran water over her hands, though they were clean.

She came back and sat down.

The clock in the hut was a tin alarm clock that had hung on a nail over the shelf in her childhood, with a face the colour of a bruised plum. Her grandmother had wound it every morning to take the readings by. She remembered the sound of it from the hut, its small cheap tick. It had no works that would keep going under water. When water reached the shelf it stopped, and it stopped at the hour the water came.

At ten past seven.

She put the pencil down.

Slowly, then, as she would have done at a bench with the gauges and a stranger's report, she set the thing out.

At ten past seven in the evening of the ninth of November the water in the supply channel stood at the shelf in the hut. The shelf was at, she thought, a little over two metres above the board's zero, since the mark of nineteen decimetres on the post had been *over the notch*, and the notch, as she remembered, was the level of the shelf. That was far above anything the channel did in an ordinary flood. It was higher than the channel stood at the top of the biggest spring.

How had the water got there?

There were two ways. She wrote them in the notebook, side by side.

*One. The sea comes over the gate. A surge. This is the report.*

She had read the report once, at twenty-three, in the archive, on a rainy afternoon in the first year of her work. A storm surge from the south-west, piled on a spring tide at the new moon. The sea at the Comporta Grande had risen over the sluice sill at twenty minutes to nine and had gone on rising until the crest, a quarter before ten. That was the account. It was the account on the plaque in all but words. It was what the village said and it had been said so long that the saying had worn smooth.

The sea came over at twenty to nine. She wrote it down. At ten past seven the sea had not come over. At ten past seven the sea at the gate had still a metre and a half to climb, and two and a half hours to climb it. Whatever water was standing at the shelf of the hut at ten past seven, it was not that water. The surge had not come yet. The crest had not come. The tide had not even begun to come in earnest.

*Two. The gate was open.*

She worked it carefully, because it was the kind of thing a person wanted to be true. She ruled the page into columns and made the sea's curve from the ledger's own high waters on the eighth and the tenth, which were nothing but the tide table she could have found in an almanac, and which the village could look up and the report had used. She laid the curve of the evening of the ninth through the points. She read off the sea at seven. It stood at twenty-five decimetres, rising. The gate at the sea channel opened onto a channel whose own water, with the gate shut, would be six or seven.

Gate shut, the channel could not rise above eight. She had it for five weeks and could have shown it to anyone. A surge could not change that. A surge was a rise in the sea, outside the gate, and with the gate closed it was kept outside the gate until it was high enough to go over the top of it. Not before. Not by two and a half hours.

Gate open, the channel would climb after the sea at a lag of an hour and ten. For the channel to stand at the shelf at ten past seven it had to be following a sea that stood, at ten past six, higher than the sea of ten past six had any right to be. And it was not. It was twenty-three decimetres, rising. She did the figures again and they came out the same. Only if the gate had been open for a long while before, and the pans had filled and the channel with them and the water had been climbing since the flood began, could the channel reach the shelf by ten past seven. Open since the early afternoon, she thought. Open since four.

She did it a third time, giving every doubt to the other side. The answer moved by a quarter of an hour. It did not move by hours.

The channel had risen before the sea. It had risen by something like two and a half hours before the sea's own peak, and by an hour and a half before the sea could have reached the gate at all. A storm surge from the sea could not do that. No surge could. Water did not climb a wall from the far side of it.

Ines sat very still. The kettle on the range had boiled and was boiling dry. She got up and took it off, and the iron handle burned her palm where the rake had made it tender, and she did not put it down at once.

A wrong record had a shape, and you found the shape and corrected it. But a record that was right, and said what no one wished to hear, gave no way out.

Her grandmother had written down the sluice every morning and every evening for forty-nine years. On the evening of the ninth she had been there, in the hut, or near it, and she had not written the page. She had written the Monday, afterwards, with a pencil that went through the paper. *Clock stopped 7.10.* She had put it down as a fact. It was a fact. It was also, Ines saw, the only line in the book that had been written by someone who knew exactly what it meant.

The village said the sea had come. The sea had not come. The gate had been open, and the water had been let in.

The gate was not a thing that opened by itself. It was a wheel, and a chain, and a lock, and it took two hands and a key. Someone had stood at it.

She sat for a long time with her hands flat on the table. The light crossed the oilcloth and touched the edge of the ledger and went on across the floor.

At last she went to the passage, where the telephone stood on its little shelf under the dead clock, and picked up the receiver. It was heavy and black and smelled faintly of her grandmother's hands. The line hummed. She dialled the number from the card in her bag, and listened to it ring in the office in Faro.

"Dr. Figueira's office."

"This is Ines Faria. I am calling for the doctor, if he is in."

There was a pause and a click. Then his voice, dry and exact, with a rustle of paper behind it. "Senhora Faria. I had your papers ready for tomorrow. Nogueira's office has confirmed the hour."

"Doctor, I would like to put the signing off. By a week."

The rustle stopped.

"A week."

"Seven days from tomorrow."

"May I ask the reason?" He waited. "It is not my business. Only I should tell you that Senhor Nogueira's offer is held to the end of the month. He was clear on it. A week from tomorrow is the third of April, and after the thirty-first his principals meet, and I cannot answer for what they will say."

"I understand that."

"You will lose the price, perhaps."

"I may."

He was silent. She could hear him thinking, and she thought that if she had been he she would have asked again. But he was a notary, and he knew the difference between a client who was uncertain and one who was not.

"Very well," he said. "I will write to Nogueira today that the signing is moved at your request. I will say there is an inventory still to be completed. Is that so?"

"It is so."

"The third of April, then. In the morning, at ten."

"Thank you."

"Senhora Faria." His voice was no different, but he had said her name again. "Your grandmother was a careful woman. When she asked me for the lamp I did not understand it. I still do not. But she did not ask for things that she did not mean."

"No," Ines said. "She did not."

She put down the receiver. For a moment she stood in the passage with her hand on it. She went back to the kitchen. The notebook lay open on the oilcloth at her column of figures, the pencil beside it, rolled a little off true. She sat and drew the notebook toward her and turned to a clean page.

She wrote the date. She wrote the hour. Then, under the line, in her narrow square hand that she used on site, she wrote what she knew and no more:

*Channel up by 7.10 pm, 9 Nov 74. Sea not over the gate till 8.40. Gate shut: channel cannot rise. Therefore the gate was open.*

She looked at the last sentence. She drew a pencil line beneath it, and then she wrote one more, plainly, so that she would not mistake it later or be tempted to soften it.

*Someone opened the gate.*

She put the pencil down on the page and laid her hand over the words, as she had seen her grandmother lay her hand on the ledger. The paper was cool and a little rough. Beyond the window the marsh had begun to go the colour of tin, and at its centre the Comporta Grande stood up small and square against the light.

Then she got up, and took the lamp from the sill, and set it on the table, and began to trim the wick.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-05.md' <<'SIR_BOOK_EOF'
# Chapter 5 — What the priest says

The lamp burned on the table all night and went out before dawn, and in the morning the kitchen smelled of hot brass and wick. Ines washed her blistered hands at the sink, dressed, and put the notebook in the cloth bag with the ledger. She did not take the rake. Rui would work the pan without her for a day and say nothing about it.

The parish house stood against the side of the chapel, as if the chapel had been leaning on it for a century. It was low and whitewashed, with a blue door and a step worn into a dish. She had not been through that door since she was seventeen. She knocked, and waited, and knocked again.

A woman in a black apron let her in without asking her name. "He is in the back room," she said. "He has a good morning when the sun is on the wall. Don't tire him."

The back room held a bed, a table, a crucifix, and a chair by the window. In the chair sat Father Aurelio, a rug over his knees, his hands on the rug. He had been a broad man. The cassock hung on him now like washing on a line. His hair was white and thin and the light came through it. When he turned his head she saw that his eyes had gone milky at the rims, but they found her at once.

"Ines," he said. "Leonor's girl."

"Good morning, Father."

"Sit. There. Where I can see you." His voice was a dry thread. "I was told you had come. I was told you were not at the funeral. That you came after, when the earth was already turned."

"I had a bus."

"You always had a bus." He almost smiled. "Sit."

She sat on the hard chair by the table. Through the window the sun lay on the whitewashed wall of the yard, and a lizard clung to it, not moving.

"Your grandmother," he said. "Eighty-four years. Forty of them at the second pew on the left. I buried her myself, though they wanted a younger man to say the words. I said I would say them." He moved one hand on the rug. "She was a hard woman to console. She did not ask for it."

"No."

"And now you have her house. And the pan."

"For a little longer."

He did not ask what she meant. He looked at the window. She waited and listened to his breath, which came with a small catch at the top of each one, like a latch lifting.

"Father," she said. "I want to ask you about the flood."

The hand on the rug lay still.

"I was in Lisbon," she said. "I was sixteen. I was told it was the sea. I was told my mother was in the lower road, and the water came, and that was all. Nobody said how. I have never asked anyone. I am asking now."

"You are asking me what a priest can say."

"I am asking what you saw."

"I saw the morning," he said. "I was at the chapel till dawn with the lamps lit. They brought them in, one by one, on doors. I counted eleven. I wrote the names in the book of the dead. I said the Mass." He drew a breath with the latch in it. "It was a terrible thing, Ines. But it was the Lord's will. It was His will, and we are not meant to read it like a ledger."

She looked at him, and he looked at her, and she saw that he had said *ledger* without knowing it.

"The sea came over the gate," she said. "That is what is said."

"That is what is known."

"Is it what you know?"

His mouth worked. "I know that the water rose, and the people were taken, and the Lord's will was done in it. I have prayed on it for twenty-five years. I find that the prayer is the same each time." He turned his face away from her, toward the lizard on the wall. "Don't dig, child. Where there is a soft place you put your foot and the ground goes. I have seen it go."

"Which ground?"

"Any."

Neither of them spoke. The woman in the apron came and stood in the doorway with a cup, and Ines stood up.

"I will come again, Father."

"Do," he said. "Bring the sun with you." He lifted two fingers from the rug, in blessing or dismissal, and let them fall.

---

The chapel door stood open, a bucket on the step, a wet cloth over its rim. Someone was cleaning, and anyone who wanted a cold place to sit could have gone in past her. Inside it smelled of wax and old stone. The light came green through the glass above the door, and the candles under the Virgin were burned down to their saucers.

The plaque was not inside. It was on the outer wall to the right of the porch, where the rain could reach it, a slab of pale limestone the size of a table-top, set into the plaster with four iron pins. She had known it was there for twenty-five years. She had known which wall. She had never in that time stood in front of it.

She stood in front of it now.

Across the top, cut deep, was a line: *9 November 1974. The sea took them.* Below it were the names, in two columns, in the plain capitals of a mason who had not been paid by the letter. Someone kept the lettering clean. The pale dust of the stone had been wiped from the grooves, and at the foot a jam jar held three stems of marigold gone slack in the sun.

She began at the top of the left-hand column and read down.

She read them slowly, one by one, as she would read a list of stations on a gauge line. A fisherman who had mended nets for her grandfather. A woman from the lower road and the man who must have been her husband. A pair of brothers who worked the Mendes pans. A schoolmaster, whose chalk dust she remembered on his sleeve. An old woman with a first name no one had given a child since. She knew most of them. She knew their doors. She knew how the stairs smelled in their houses and which of them had kept a dog. She read ten names and they went into her one after the other, like stones into a bag, and each one made the bag heavier to hold.

The eleventh was the last on the right-hand column, at the foot, just above the jar.

She did not look at it. It was Leonor Faria, her mother, and she did not look.

She looked at the stone beside it, at the bare plaster, at an iron pin with a bloom of rust running down from it in a brown tongue. She looked at the marigolds. She knew where it was and how long it was, the length of the shape on the stone, six letters and a space and five. She knew that if she lowered her eyes by the width of her hand she would see it. She kept her eyes where they were. A bee went into the porch and came out again. Inside the chapel someone moved a chair.

"I have not got to it," she said aloud, to no one, to the stone. Her voice was ordinary. "Not yet."

She turned and walked away from the wall, down the path of beaten earth, and did not look back, and her hands, in the bag-strap, were cold.

---

The Comporta Grande was a mile out. She took the bank path from the end of the lower road, and the wind came off the sea channel with salt in it, and the marsh lay on her left in its beds, brown and silver and still. A few of the pans had been flooded for the spring. In one, a line of white birds stood in the shallows with their heads under their wings.

She had not meant to go to the gate. She had meant to go back to the house and eat. But the path went on, and she went with it, and the gate stood up ahead of her at the elbow of the channel, square and grey, with its wheel and its iron stanchions and the old stone gate house at one side, shuttered, with weeds at its door.

Below the gate house, on the dry side of the bank, a man sat on an upturned crate with a net across his knees.

He was old and wide, in a blue jersey gone to the colour of the sky and a cap pulled low. The net was a heavy brown one, a trammel, and he had it pegged to the post of the landing stage by one corner. His fingers moved in it with a wooden needle, in, round, pull. She watched him make three knots before he knew she was there. Then he did not look up. He made a fourth.

"Senhor Pires," she said.

The needle stopped for the length of a knot.

"I'm Ines Faria," she said. "Benedita's granddaughter. Rui Matos said you kept the gate."

"Forty years." He said it to the net. His voice was slow and thick, as though it did not often get used. "The gate. The wheel. The oil." The needle went in again. "Not now. They have a boy from the board who comes, once a month, with a book."

"Then you know it better than anyone."

"I know it."

She came closer, and stopped at the edge of the landing, where the planks went green. The water in the channel moved past under them, slowly, making its small noise against the posts. She could smell tar and wet hemp and the old man's tobacco.

"I am a hydrologist," she said. "I read water. I have come to see how the gate stands, before the meeting. Duarte Mendes means to build a new one."

"So they say."

"What was it like? In your time. How did she work?"

"She worked." The needle. "Open on the ebb, shut on the flood. Oil in the spring. A new chain in the year of the cold. She was a good gate."

He had a face she half knew. It was broad and flat, the nose broken once and set crooked, and the eyes under the cap were the pale brown of strong tea. She had seen it at the back of Mass, when she was a girl. She had seen it, she thought, in the doorway of the chapel that morning, in the dark, with the lamps coming in on doors. She did not know if that was a memory or something made by being told.

"Senhor Pires," she said. "I want to ask about 1974."

He put the needle down on his knee.

It was very quiet. The water moved. Far off on the sea wall a gull cried once, and the cry carried a long way.

"The ninth of November," she said. "Who had the gate that afternoon?"

He did not answer. He put his net down, slowly, in a heap on the crate, as if it were something that might spill. He stood up. He was taller than he had looked sitting, and stiff, with one shoulder carried higher than the other. He looked at her once, and it was not an angry look, if it was a look at all. It was a look like a man's glance at a sky that has changed.

"Tide's making," he said.

He walked away from her along the bank toward the village. He did not hurry. He did not look back. His boots went on the dry clay, and the sound of them grew small, and a man in a cap went smaller on the path, and then the path turned behind a bank of reeds and there was only the reed.

The net lay where he had left it, with the wooden needle still threaded in the last knot he had made. She looked at it for some time. The tide, she noted, was not making. It had another hour to run out. She had the table in her head as she had the multiplication tables.

She turned to the gate.

She did not go near the gate house door. The key was in her bag, in a fold of the tea towel, cold and heavy as a hand-sized piece of the night. She looked at the nailed shutters and the brown weeds at the sill. Then she walked back the way she had come, past the net, and did not touch it.

---

Clara had written the invitation on the back of a seed packet and pushed it through the door of the yellow house: *Supper at ours, eight. Papa insists. Come as you are.* Ines had looked at it a long while and decided it was not an invitation she could refuse.

The Mendes house stood on the corner of the square, two storeys of blue and white tile, with a lemon tree in a tub by the door, its fruit hanging like small lamps. Clara opened to her. She wore a grey dress and her hair, cut short, was damp from the sink. There was flour on one wrist.

"You came," Clara said. "I had a bet with myself."

"Which way?"

"I won't say." But she took Ines's coat and hung it herself, and her hand rested a moment on the shoulder of the bag, where the ledger was, and was lifted.

The dining room was long and warm. The table was laid for three: white cloth, thick glasses, a loaf in a basket, a dish of grilled sardines, a bowl of rice cooked in the broth of something that had come out of the sea that morning. Along one wall ran a sideboard crowded with photographs in silver frames. Over it hung a clock that ticked.

Duarte came in last, from the office at the back, in his jacket and no tie. He had washed. His silver hair was combed flat with water and the pale eyes went round the room and came to rest on her with what looked like pleasure.

"Ines," he said. "In this house. Sit, sit. Your grandmother used to come at Easter. She'd bring salt in a twist of paper, as if we had none."

"She did that everywhere."

"She did." He took the chair at the head of the table. Clara sat on his right, Ines on his left. "Clara, the wine."

Clara poured. It was a dark red from a bottle without a label. The sardines went round, and the bread, and for a while they ate and said small things. The weather. The price of fuel. A cousin of Clara's in Setúbal with a new baby. The clock ticked on the wall. Duarte ate neatly, tearing the bread, and the talk went where he steered it. He asked about Lisbon. He asked whether she had a flat or rented rooms, and nodded as though she had told him something that confirmed a view.

Ines said what she had to say. She did not say what she had been thinking. She watched her plate, and the flames of the two candles, and now and then she watched the man at the head of the table.

At the end of the meal Duarte pushed his plate aside and took up his glass. He stood. It took him a moment, with a hand on the table. Clara looked at the cloth.

"I will say a word," he said. "Because it is the week, and because there is a guest at the table who has the right to hear it said in this house." The pale eyes went round them both. "There is a Mass for the dead of the flood every November. But this is a week when the house is open, and the dead are close. I knew every one of them. I carried some. I will not say their names. They are on the stone, and they are in us." He lifted the glass. "To the memory of the eleven. May they rest, and may the village that is left keep faith with them."

"The eleven," Clara said, very low.

Ines raised her glass. She did not say anything. She was watching his hands.

They were big hands, long in the finger, the knuckles heavy. The left lay flat on the cloth, steady as a board. The right held the stem of the glass at the foot, with the thumb along it. The skin was clean and a little soft, a warehouse man's hand, scrubbed. She looked for the places where a grip wears a callus. There were none on the fingers. There was a pale band on the third finger of the left, where a ring had been and was not. The glass did not tremble. Not a drop moved in the wine.

But the thumb moved. As he said *keep faith* it went along the stem of the glass and back, once, as a man tests an edge. It did it again. He did not seem to know.

She thought of a shaft black with palms, and in it a hollow the shape of a grip. She laid his hand against that hollow in her head, and it did not fit, and she did not know whether that meant anything at all. Hands changed. In twenty-five years a man could stop doing everything with them but this.

"Drink," Duarte said, kindly, to her. "Please."

She drank. The wine was thick and warm and tasted of iron. He drank, and set down the glass, and the base of it touched the cloth with a small clean sound.

"Now," he said. "Clara will bring the coffee, and we will talk about something that is not dead."

Clara got up. When she passed behind her father's chair her eyes met Ines's across the candles, and held there a moment too long, and moved away.

Ines walked home in the dark by the lower road. The doors were shut. A light burned behind the curtain of Lurdes's house, and the chair in the window was turned square to the marsh, and she knew without looking that it was occupied. She passed under it with her head up, and let herself into her grandmother's kitchen, and struck a match.

The lamp was where she had left it, on the table, with its trimmed wick. She lit it. Then she carried it to the window and set it on the sill, facing out, where it could be seen from the road, and from the marsh, and from the chair.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-06.md' <<'SIR_BOOK_EOF'
# Chapter 6 — The gate house

Rui came to the pan at first light with the tea flask and found her already there, standing on the bank with the cloth bag across her chest.

"You have not slept," he said.

"I slept."

He looked at her boots, at the mud on them, at her hands in the bag-strap. He did not say that she had been at the gate already, though the clay on the left boot was the grey clay of the channel bank and the pan's clay was brown. He unscrewed the cup from the flask and poured and held it out.

"I want to open the gate house," she said. "Today. You said nothing was in it."

"That is what I was told."

"By whom?"

"By everyone." He took back the cup after she had drunk, and drank himself. "Pires had the key. When he gave up the gate the board never asked for it. People said it was lost. Nobody wanted it found."

"I have it."

"I know. You have carried it two days like a hot coal." He screwed the cup back on. "I will come. You should not open a shut place alone."

"Why not?"

"Because of what you will do with your face," Rui said, "if there is something in it."

---

They went by the bank path with the sun low behind them, so that their shadows lay far out ahead on the water. The wind had dropped in the night. The channel was a flat sheet with a skin of light on it, and the white birds stood in the beds with their legs doubled in the reflection. Neither of them spoke. At the elbow of the channel the gate rose up, grey and square, and the landing stage lay below it green and empty.

The net was gone from the post. The crate was gone too.

Rui looked at the post and said nothing.

The gate house stood a little back from the wheel, a stone hut with a roof of old tile and one door, low, of grey planks gone silver at the edges. The shutters on the one window were nailed, as she remembered. In her childhood this had been a place you did not go, any more than you went into the sacristy. Nettles stood about the step. The weeds she had seen two days before were taller than she had thought.

But the path to the door was not weeds. A line ran through them, narrow, flattened, the way grass lies when someone has walked the same way more than once. She stood and looked at it.

"Cats," Rui said.

"Cats do not walk in a line."

"These do."

The door had a padlock, a heavy one, black with rust at the shackle. She took the key from the fold of the tea towel and it was colder than the morning. The twine was soft with handling. The tag said *Comporta* in her grandmother's upright hand, and she turned it face down against her palm.

The key went into the lock. She had expected a fight. She had expected to put her weight on it, to spit on it, to send Rui for oil. It went in as if it were being returned to a drawer. It turned with a dry small clack, and the shackle jumped up out of the body of the lock, and hung.

"That was oiled," she said.

"Yes."

"Rui."

"I see it."

She drew the padlock out of the hasp and held it, heavy in her palm. There was a bright thread of grease along the shackle that her thumb picked up. She smelled it. Machine oil. New enough that the sea smell had not got into it.

She gave the lock to Rui. She pushed at the door, and it swung inward without a sound.

---

The room was dark, and it was dry, which was the first strange thing. A closed place at the edge of a marsh should have been wet. It should have smelled of rot and of the green that grows on stone. This smelled of oil, and of dust, and faintly of a cold pipe.

The only light came from the door and from thin threads between the shutter boards. When her eyes had taken what they could, she saw that it was a single room, no longer than a boat. A bench ran along one wall with nothing on it. A coil of rope hung from a peg. Under the shuttered window, bolted to a block of stone set in the floor, stood a winch: an iron drum, a crank, a ratchet, and a chain that went away from it through a slot in the wall toward the gate.

She went to it. She put her hand on the drum and took her hand away and looked at her palm, which was black and slick.

"She is greased," she said.

Rui came and bent. He put his own finger to the pawl of the ratchet and rubbed it between finger and thumb. "Not this winter," he said. "Not last year, either. But not twenty-five years ago." He worked the crank an inch. It moved with a low sound like a cow breathing, and the chain ran, and a link slid by with the shine on it.

"Pires does this?"

"Pires has not a key." He looked at the lock in his hand. "Or he has had one made."

"The board's boy?"

"The boy comes once a month with a book. He reads the level from the outside and goes to the café." Rui let go of the crank. "Look at that."

He was looking at the chain where it left the drum. A little way along, a heavy lock sat on it, the old kind, a box of black iron with a hasp, closed over two links so that the chain could not be paid out past the lock. It was what a keeper would put on his gate when he wanted no one else to open it.

The chain had been cut.

It had been cut on the near side of the lock, where the lock held the two links. The links lay open like a pair of lips. The lock itself still hung on the chain, closed, with the cut ends on either side of it. The iron at the cut was bright, and there was a little curl of it on the stone below, shining.

"That is new," she said.

"The cut is new."

"Not the lock."

"The lock is old. The cut is a few weeks." He knelt. In the light from the door his face was the colour of the bank. "Someone took the lock off the gate, and left it here for a keeper's pride. That is what I think. Someone did not want it to be said the chain had been broken, so he cut the chain and hung the lock back on it, where it would look as it always looked." He put his finger to the bright end. "You would not see it from the door."

"But you would see it from the winch."

"Yes."

"Who comes to the winch?"

"No one," Rui said. "No one has come to the winch in thirty years."

She did not say what she thought. She had thought it in the dark at the table three nights before, and she did not need to hear it said in a stone room with the oil on her hands. She looked up, because she was a person who looked at the whole of a room before she looked at its detail. She looked along the wall above the bench, along the beams, at the corner behind the door.

On the wall by the door, at the height of her shoulder, a nail had been driven into the stone joint. Something hung on it.

She walked to it. She did not take it down at once. It was a piece of iron the length of her hand, bent and twisted: the half of a hasp, the staple end, with a screw-plate still on it and two broken screws. There was a cut through the bar. It was as clean as the cut in the chain. A paper tag was tied to the staple with fine string, and the tag had gone the colour of tea.

On it, in pencil, in a small upright hand with crossed sevens and a long tail on the *g*, were two words and a number. *Nov 74.*

She stood very still.

"Rui."

He came and stood beside her. For a while the two of them looked at it and did not touch it. Out on the channel a gull went over, and its shadow crossed the door and was gone.

"That is her hand," Rui said.

"Yes."

"She hung it here."

"She hung it here," Ines said. "And she locked the door, and she put the key under the book in a biscuit tin. And she kept a book of tides for forty-nine years and wrote *Pan flooded* on a Sunday, and that was all."

She lifted the hasp from the nail. It was heavier than it looked. The cut was square and flat, with a lip of metal pushed up on one side, and she turned it in the door-light to see the other end. The tag turned with it. On the back, there was nothing. Only the stain where a thumb had held it.

"A lock off a door," she said. "This one?" She nodded at the door they stood in.

"Not this one." Rui took it from her and held it against the door-frame, where the iron had been fixed. The screw holes did not match. "It's not this door's. It's older. Smaller. It is off a padlock of the kind you put on a hatch, or a gate, or a box." He turned it. "Hold your hand here."

She put her hand on the bar.

"The cut goes through the bar," he said. "Look at the burr. It is pushed up on this side, toward the plate. A man cutting a lock from outside pushes the burr in. He cuts toward himself and the jaws bite from his side." He turned it again, and touched the lip with his thumbnail. "This was cut from the inside. By someone standing where we are standing. Where the door was shut at his back."

"The door was shut."

"The door would have been shut, and the shutters nailed, and the key in his hand. That is the only way to be inside." He set the hasp in her palm. "Someone had a key, Ines. Someone cut this lock where nobody would see him do it, and did the thing that needed doing in here. Then your grandmother, or someone for her, came after, and picked up what was left, and wrote a month and a year on it."

"November."

"November."

She closed her hand on the iron.

He did not move. He had taken off his cap, which she had not seen him do before, and held it in both hands in front of him like a man at a graveside. His hair was black going grey, flattened by the cap. His face was very tired.

"I want to ask you for a thing," he said.

"Ask."

"Do not show that to anyone in the village."

She looked at him.

"Not Lurdes. Not the girl at the shop. Not Clara." He did not look away. "Not the priest, though he is too old for it. Not any man in the Café Sol who says he is your friend and your grandmother's friend. I will tell you why, if you want me to, but I would rather not, because I do not know it all." His voice was level. "I have a pan, and a roof over my head that is not mine, and a shed with a green door. I have no right to ask you to think of that. I am asking you to think of it."

"You are asking me to hide it."

"I am asking you to keep it in your bag for a time. It is not the same."

She weighed it in her hand, and it was an ugly small bar of black metal, and it weighed what a stone does. The morning went on in the doorway. A bird began somewhere in the reeds, and stopped.

"For a time," she said.

"Thank you."

"I have not said yes to the rest."

"No," Rui said. "I know you have not."

She wrapped it in the corner of the tea towel, with the tag turned in. She put it in the bag next to the ledger and the key. They locked the door behind them and she hung the padlock back on its hasp. She did not turn the key all the way. She left the shackle open, a hair's breadth, as it had been found.

---

She went to the pan alone in the afternoon. Rui had gone to the sheds, to see to a sack of salt that would not wait. The water in the beds lay still. The clay was drying in the first pale scales, and the rake lay where they had left it, its head in the sun, its black shaft with the pale smooth hollow, like a bone that has been handled.

She did not take it up. She sat on the low bank by the hut with the bag on her knees and looked at the line of the old measuring post. The mud line was gone from the wood now, scrubbed by twenty-five years of rain, but she knew where it had been. Nineteen decimetres above the notch. Her grandmother had written that in pencil, pressing, the day after.

She was still looking at the post when someone came down the bank behind her. She knew the step before she turned. It was lighter than Duarte's and quicker than Rui's, and it did not try to be quiet.

"They said you'd be here," Clara said.

Clara stood at the top of the bank with her hands in the pockets of a grey cardigan. The wind pressed the cardigan against her. Her cropped hair had the white strands over one ear. She was looking, not at Ines, but at the pan, the beds and the hut and the tilted post, the way a person looks at a house they were once let into.

"Clara."

"I used to bring you bread here. Do you remember? Your grandmother would send me home with a twist of salt, and I'd say it was for my mother, and it was always for you." She took a hand from her pocket and put it back. "I came to say something. I have been going round it all morning. I'll say it badly."

"Say it."

"Leave it alone."

Ines said nothing.

"The past," Clara said. "Whatever you are doing with that book. I saw you in the hall yesterday, with your hand on the bag. I saw your face at supper. Papa did not see it, or he did, I don't know. I don't know what you have found." She was still looking at the post. "I am asking you to leave it. Sell the pan. Or don't sell it. But leave what's in the ground. It is eleven people and their children and the people who loved them, and every one of them has been living on it for twenty-five years. It holds. It holds because nobody leans on it."

"That is what Father Aurelio said."

"Then he is right."

"He said there is a soft place where the ground goes."

"He is old," Clara said. "He is old and he is kind."

Ines stood up. She did not know that she was going to. She held the bag against her, and she was a head shorter than the woman on the bank, and she looked up at her, at the brown eyes and the flour that was no longer on her wrist.

"The water was up in the supply channel before the sea," she said. "At ten past seven by the clock in this hut. The sea was not over the sill till twenty to nine. It is in my grandmother's hand, and I have done the sum, and it does not come out any other way. The gate was open. It was open for more than an hour before the surge, and the channel ran up the marsh with nothing to stop it, and the water got to the hut and the lower road and the houses. The sea did not take them. It was let in."

She heard her own voice, level, the voice she used at the lectern.

"I think someone opened the gate on purpose. I think it was done by a man with a key. I found a lock this morning that someone cut from the inside, and my grandmother hung it up and wrote the month on it, and she did not say why. I think she knew who. I think half this village knows, or knows enough not to ask. And I think your father sat at his table last night and drank to the eleven with a hand that did not shake."

The wind went over the beds. Somewhere behind the hut, Rui's tin clock, the new one he had hung, which she had not noticed before, ticked on its nail.

Clara did not speak.

She stood where she was, with the grey cardigan pressed to her, and her face did not change. It went quiet. It went the way the marsh went when the wind dropped, as if something had been taken out of it, and what was left was only the surface. She looked at Ines for a long time. She looked at the bag, and at the hands round it. Her lips parted, and Ines waited for her to say what she had come to say, or what she had not.

Clara took her hand out of her pocket. She turned. She went up the bank, at an ordinary pace, to the top of the path, and along it, and the grey of her cardigan went into the grey of the clay and the reeds. She did not look back. She did not say one word.

Ines stood on the bank until the path was empty.

Then she sat down again, and opened the bag, and unwrapped the corner of the tea towel. The hasp lay on the blue stripes. The tag had curled. In the hard afternoon light the pencil on it shone, a small upright hand, two words and a number, and she put her thumb on it where her grandmother's thumb had been, and kept it there.

Then she took the pencil from her notebook and wrote under the day's date, *Gate house. Winch greased this winter. Chain cut, new. Hasp cut from inside. Who has a key?* She looked at the last line, and drew a ring around it, and under it, smaller, wrote a name she did not say.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-07.md' <<'SIR_BOOK_EOF'
# Chapter 7: Father Aurelio

The knock came after midnight. Ines was at the kitchen table with the lamp low and the ledger shut under her hand, and for a moment she took the sound for the house, for the old timbers settling. Then it came again, three blows, flat and patient, on the front door.

She carried the lamp down the passage. The dead clock watched her go by. She slid the bolt and opened the door a hand's width, and the night air came in with a smell of wet reeds.

A man stood on the step in a black coat buttoned to the neck. He was small and stooped, with a long grey face, and he held his hat against his chest with both hands. She knew him, as she knew most faces in the village, from a long way back and not well. He had swept the chapel porch when she was a girl. He had rung the bell.

"Dona Ines," he said. He said it loudly, in the flat voice of the deaf, and he did not seem to hear that it carried down the dark street. "The Padre asks for you."

"Now?"

He watched her mouth. She said it again, slower. He nodded.

"He asks for Benedita's granddaughter. He has asked since the evening. I said you would be in bed. He said you would not." He turned the hat a quarter turn in his fingers. "He is my cousin. He has not asked for anyone in twenty years."

She went back for her coat. She put the lamp out, and stood a moment in the dark kitchen with the smell of the burnt wick, and then she took the bag from its hook, because she had not gone anywhere without it since the gate house. The hasp was in it, and the key, and the black book. She did not think about it. She put the strap over her head, and went out, and pulled the door to behind her.

They walked through the village without speaking. There was no use in it. The sacristan went a half step ahead with his hat back on, and his shoes made a small dry sound on the stones. No window showed a light. The tiled front of the Mendes house gave back what moon there was, every shutter closed.

The parish house had a lamp lit in the front window. The blue door stood open an inch. In the passage the housekeeper waited with her arms folded, and she did not say a word. She looked at Ines, and she looked at the bag, and she stepped aside.

---

The back room was warm and close. Someone had lit the small stove, and it ticked as it cooled. The crucifix hung over the table. The bed had been made and not slept in, and the rug lay folded on its foot.

He sat in the chair by the window, where he had sat in the day, but the shutters were closed now. He had been dressed. They had put the cassock on him, with the buttons done wrong by one, and his white head lay back against the chair. His hands lay on the arms. They were very thin. The veins stood on the backs of them like cords laid under paper.

"Here she is," the sacristan said, loudly, to the room. "I have brought her."

The old man's eyes opened. They were milky at the rims, as they had been in the day, and they took a while to find her. They went past her to the door and came back.

"Benedita," he said.

"Her granddaughter, Father. Ines."

"Yes." He breathed. There was a small catch in it, a thread caught on a nail. "Yes. Ines. Leonor's girl." His hand shifted on the chair arm. "Sit. There is a stool. Don't stand over me. I am not a thing to be stood over."

There was a low wooden stool by the stove. She took it and set it close to the chair, and sat with the bag in her lap. The sacristan stayed in the doorway, a black shape with his hat, and the housekeeper came and stood behind him. The priest looked at them.

"Go and sit in the other room," he said. "Both of you. Cousin. Go."

The sacristan did not hear. The woman touched his sleeve and he looked at her mouth, and then he looked at his cousin, for a long moment, and went. The door stayed ajar. Ines could see a strip of passage and the edge of the woman's apron.

"They think I am dying," the priest said. "They have been thinking it since the evening." The edge of his mouth moved. "Give me your hand."

She put out her hand, and he took it. His grip was dry and light and much colder than the room, and she closed her fingers around his and held them. He looked at their two hands as if they were something he had not seen before.

"You came to me in the day, with your question. I sent you away. I gave you my talk of the soft ground. I am sorry for it. It was true, and it was what I say."

"It was what you say to everyone."

"It was what I say to myself." He coughed, a small dry labour, and she held his hand through it and did not move. When it ended he lay a while with his eyes shut. "I have not much breath. I will use it badly if I use it for the wrong things. Listen, and do not ask me yet."

"I am listening."

"Your grandmother." The eyes opened, and now they were on her face and stayed there. "She came to me once. A long time ago. At night, as you have come. She came to the back door, with a shawl over her head, and she stood where the sacristan stood, and she would not sit. She gave me something. She gave me what she could not keep."

Ines did not speak. The stove ticked.

"I will not tell you what. I said I would not, and it is the one thing in that matter I have kept." He swallowed. "I took it because she asked and because I could not say no to her, nobody could, and I told her I would do what was right with it. I did not. I did not do what was right and I did not do what was wrong. I kept it. That is a thing a man can do for twenty-five years, if he is clever. Keep it and call it keeping."

"Where?"

"Ah." The corner of the mouth again. "Where does a priest keep a thing? Not in the house. A house is turned out when the priest dies. Not in the cellar. I thought of the ground, and I could not. I put it where people leave what they can spare."

She waited.

"That is all of it. Where people leave what they can spare. A widow's coin. A fisherman's tithe, after a good week. Nobody looks at it there, and nobody takes it out. It is safe among small things. And it is not mine to open." The hand in hers tightened, barely. "The council opens that place. Only at Easter. Once a year. Not before, not by me, not by anyone alone. They count it, and they write it down, and it goes to the roof and the bread for the poor. I made sure of that, years ago. I told myself that was the reason."

"And what was the real one?"

"That I wanted someone else to be the one." He said it gently, and with no shame she could hear, as a man gives the hour. "If I could not use it, and I could not burn it, then let it sit in the way of Easter, and let the day come, and let the hands be some other hands. I have waited for twenty-five Easters for a better man."

She felt the cold of his hand come up into her wrist. She did not take hers away.

"Father. Is it in the chapel?"

"I have told you what I can."

"Is it the page? Is it a page from the ledger?"

He turned his head on the chair. It took him a long time. The lamp laid its small light on the side of his face, on the thin skin by the eye and the white stubble the sacristan had not shaved, and she saw that he was looking at the shuttered window as if he could see through it to the wall of the yard, and the sun on it, as in the day.

"She was so exact," he said. "Benedita. Every day, in pencil. Every tide. I used to say to her, You write down the sea as if it owed you money. She said, It does." His breath caught and went on. "I should have given it back to her. That is what I think of. I should have put it in her hand, and said, You keep it, you were the one who saw."

"Saw what, Father?"

"I have said all I will say." It was not harsh. It was a door closed, softly, by someone who had spent his life closing doors on people he loved. "I am a coward in small things, Ines. I was a coward in one large thing. A man should be let to be a coward in one thing only, and I have had more than my share. Do not make me sorry I sent for you."

"I will not."

"No." He looked at her at last, fully, and for a moment the milk went out of his eyes and they were grey and level, and she saw the man who had counted eleven on doors by lamplight and written down their names. "You have her mouth. Your mother had her father's. I looked at you in the day and I thought, It is Benedita, come to ask me. And I did what I did the first time. I sent her away."

"I came back."

"You came back." He closed his eyes. "I think I have been waiting for that, too."

---

He slept, or seemed to. She sat on the stool with his hand in hers and the bag against her knee, and the stove ticked, and ticked more slowly. In the other room the sacristan's chair creaked, and the woman said something low, and was quiet.

She counted his breaths, because she had been trained to count things. Four to the minute, then three. A long wait, and one more. She had sat in a Lisbon hospital with a colleague's father, the winter before last, and she knew what the wait was. She did not call out. She thought of the two in the next room, and she thought, Let him have this. Let the room be the size it is.

"Ines."

He had not opened his eyes. His voice was almost no voice.

"Yes, Father."

"Don't let them tell you it was the Lord." The breath caught. "The Lord was in the chapel. He had a great deal to do. He was not at the gate."

She said nothing. She tightened her hand.

"It is a thing the village needs," he said. "To think so. I have said it from the pulpit. It is the kindest lie I know. It is still a lie." A pause, a long one. "Tell her I kept it. Tell Benedita I kept it dry."

"I will tell her."

"Good girl."

His fingers moved once in hers, as if to take a grip, and then they did not move. The breath went out of him on a long even note, no louder than the stove, and she waited for the next one. She waited as she had waited in the hospital. She counted, to ten, to twenty, to sixty. The lamp burned. She sat with the dry cold hand in hers, and she did not let go of it, and she looked at his face, which had not changed. It had only stopped being asked for anything.

She did not know how long. A long while after, she called, not loudly. "Senhora."

The housekeeper came in first. She stood a moment at the chair, and then she crossed herself, quickly, as one dusts a table, and put two fingers against his neck. She took them away. Behind her the sacristan had come into the doorway, and he looked at his cousin's face, and then at Ines, and he did not need the words. He took off his hat again. He had put it on, she saw, to go out, and then not gone.

He crossed the room. He went to the table under the crucifix, where a short white candle stood in a saucer with a thumb of old wax at its foot. He struck a match on the stove. His hand was steady. He lit the candle, and held the match until it burned his finger, and shook it out, and set the candle in the saucer in front of the cross.

The flame stood up straight. It leaned a little when the woman moved, and then stood straight again.

Nobody spoke. The sacristan stood with his back to them, looking at the light. Ines felt his hand in her own, still, the nails faintly blue, and she laid it down on the arm of the chair, on the other, and put the cassock's cuff over the wrist where it had ridden up.

Then she got up from the stool. Her knees hurt. She had sat so long she had not known.

---

At dawn she walked to the chapel. She could not have said why. She told the woman she needed air, and the woman nodded, and she let herself out by the blue door, and the step was cold and grey and wet under her boots.

The light came slowly, as it did off the marsh, from nowhere and everywhere, a thinning. The sky over the pans was the colour of a pewter plate. A gull stood on the chapel roof ridge with its head under its wing. A dog went along the foot of a wall.

She stood on the worn flags before the porch. The plaque was to her right, on the wall, pale in the half-light, the iron pins dark at its corners. She did not turn to it. She looked at the chapel door instead, the heavy door with its iron studs, and the keyhole under the handle, and she thought, as she had been thinking for some time without knowing, of a small wooden box with a slot in its lid.

She had no picture of it. She had passed it at the funeral and not seen it. A box by a pillar, near the door, where people put a coin on the way out. She tried to see it, and could see only her grandmother's hand, on a Sunday, letting a coin go.

Steps came across the square.

She did not turn at once. She heard them cross the stones, heavy and unhurried, the steps of a tall man who had never needed to hurry. A coat flapped. A key ring knocked softly against a thigh.

Then she turned her head, a little, and looked.

Duarte Mendes came along the side of the square from the direction of the lemon tree. He wore the same jacket as at supper, with no tie, and his silver hair was combed wet. He had dressed with care. He carried a sheet of paper folded in his left hand. His right hand held a ring of keys, and the ring was large, and she saw that it held more than the keys of a house.

He did not see her at first. He crossed to the chapel porch and stopped before the door and looked up at the lintel, the stone cross, the lamp bracket, as a man looks at a property. Behind him at the corner a boy appeared, one of the boys from the sheds, with a ladder on his shoulder, and stopped, and waited.

The priest had been dead two hours. The news had gone from the parish house to the square before the light, as news did, by no road she could name. And here came the churchwarden, with the paper in his hand, to take charge of the keys.

He took the first step up. Then he saw her.

He did not start. He stood with one foot on the porch step, and his face, loose under the jaw, took her in. His pale blue eyes went to her face, to the bag across her coat, to the wet hem of her skirt, to the door of the parish house over her shoulder, and she watched him add it, one figure to another, as she had seen him add a bill.

"Ines," he said. His hand went up to his hair and came down. "You were with him."

"Yes."

"I was told." His voice was low and kind, a voice for a funeral. "A good death? He was not alone?"

"He was not alone."

"Thank God." The thumb moved on the ring of keys, along the iron, as along the stem of a glass. "He was a great man. Of his kind. Such men do not come now. I had word at five, and I came as soon as I was dressed. The chapel must be secured. It is my duty, you understand, as warden. Things are left, at a time like this." He lifted the folded paper slightly. "The council has agreed it. A temporary arrangement. I will take the keys from the house, from the three, and keep them till the new priest is named."

He was waiting. She saw that. He had left a space the width of a question, and he stood in it quietly, and let the light come up on his clean soft hands.

She thought of the hasp in her bag with its tag turned in. She thought of the dry hand on the arm of the chair, and the candle. She thought of a dying man's words, that he had kept it dry. She did not look at the chapel door. She did not look at the stones of the porch, or the plaque, or the corner where the boy stood with his ladder.

She looked at Duarte Mendes, and held the bag with both hands, and said nothing.

After a while he nodded, as though she had agreed to something. He touched his chest, in the old way, for the dead, and went up the step. He put a long black key in the lock. The green ribbon hung from its bow and swung against the studded wood.

The door opened. The dark of the chapel came out to meet him, cool and smelling of wax and wet stone, and he went in, and the boy came after with the ladder, and the door stayed open behind them on the grey morning.

Ines went down the step. At the edge of the square she stopped and put her hand into the bag, and found the cold iron of the hasp through the cloth, and held it until the iron took her warmth. Then she walked home across the stones, past the lemon tree and the shuttered house, to light the lamp in the window, though it was day.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-08.md' <<'SIR_BOOK_EOF'
# Chapter 8: The funeral

They buried Father Aurelio on the third morning, in rain that did not fall so much as hang.

Ines walked to the chapel with Lurdes on her arm. The old woman had put on a black coat that smelled of camphor, and she kept her eyes on the stones, one step and then the next, as if the square were a plank over water. Neither of them spoke. A bead of rain sat on one of the grips in her hair.

The whole village was coming. They came out of the lanes in ones and twos, men in the good jackets they wore to weddings and the bank, women with scarves tied under the chin, children kept close by a hand on the collar. The fishermen from the lower road stood in a row along the wall with their caps in their fists.

The plaque was on the wall to the right of the porch. Ines went past it with her eyes on the door. The marigolds in the jam jar had been changed. They were new, and bright, and wet.

Inside, the chapel was full before the bell stopped. It smelled of wax and wet wool and the cold of old stone. She had not been in it since the other funeral, the one she had missed, and she saw now what she had not seen on the dawn she stood outside: how small it was, how low the roof, how close the benches stood. People had to turn their knees to let others pass. There was a pillar by the door. She looked at it as she went by.

There was no box.

She looked again, and there was a nail in the pillar at the height of a hand, and a paler square on the plaster below it, the size of a loaf. That was all. The box was somewhere else. Somebody had taken it down. She took the nail and the pale square up the aisle with her.

Clara had kept a place on the third bench, with her coat laid across it. She wore black, and she moved the coat without a word and let Ines sit. Lurdes went in beside them and found the missal with her thumb. On the end of the bench, in the aisle, the bearers' shoulders went by with the long box between them, six men, and Ines watched their feet.

Rui was one of the six. She had not known. He walked at the back on the left, in a dark jacket too short at the wrist, and his face was set and brown and clean-shaved so close it had nicked at the jaw. He did not look at her. He looked at the end of the coffin and kept it level.

The Mass was said by a priest from Faro, a young man with a cold, who read quickly and blew his nose between the readings. Nobody minded. Nobody had come for him. The sacristan sat in the front bench with his hat on his knee and watched the young priest's mouth, so as to know where they were.

Near the end Duarte Mendes went to the front.

He did not use the pulpit. He stood on the step below the rail, with his hands folded in front of him, in the black suit she had not seen before, and his silver hair was dry now and brushed back. He waited until the chapel was quiet. It was always quiet for him. She saw that, from the third bench. It went quiet the way a marsh went quiet when the tide turned.

"He buried my father," Duarte said. "And when my wife died he sat in my kitchen four nights and did not say a word, and it was the best thing that was said to me." He let that lie. "Thirty-eight years. There are not many left who remember Alvor without him. I am one. I will tell you what I remember."

He told them. He told them about the winter the roof fell in and the priest said Mass in the warehouse among the sacks, with salt dust on his hem. He told them how the old man had walked the bank in all weathers to the sick, and come to a door once with his cassock black to the knee, and said, Tell the marsh I apologise for it. Somebody laughed in the back and stopped.

Ines sat with her hands in her lap. She watched the big clean hands as they unfolded and folded. She thought, He is good at this. It came to her without heat, the way a reading comes off a gauge. He was not lying. Every word of it was true, and he had chosen it, and he knew what each of them would do in the room.

"And in the worst night this village has known," Duarte said, "he stood in this chapel till the morning. He received our dead. He wrote their names. He did not sleep, and he did not ask us what we had done or not done. He kept the door." His voice did not rise. It went lower. "We are not a village that says things. We are a village that keeps the door. He taught us that. I think it is the best thing we know."

There was a sound in the chapel then, not a word. It was the sound of a hundred people breathing in.

Beside her Clara sat quite still. Ines did not turn her head. She saw only that Clara's hand, resting on the coat in her lap, had closed on a fold of the cloth and was holding it hard enough to whiten the knuckles.

---

They put him in the ground by the south wall, near the corner, under the bay tree. The rain thinned while they did it, and a pale light came across the marsh, and the salt in the nearest pans stood up white in it, rows of it, like linen put out to dry.

She stood at the back with the women. From there she could see the bearers lower the ropes. She could see Rui at the third rope. Beyond them, along the wall, there was a row of small stones, and flowers in jars, and at the very end, nearest the gate, a plain slab with a name cut into it she could not read at that distance, and a clay pot, empty. She looked away from it.

She did not stay for the food. She told Lurdes at the gate that she had a call to wait for, which was not true, and Lurdes looked at her with her pale watching eyes and said, "Go on, then," and patted her arm as one pats a horse.

The telephone rang as she came in. The black receiver in the passage under the stopped clock shook on its cradle with the force of it, and she stood a moment with her coat half off and let it ring three times. Then she lifted it.

"Dona Ines." It was a smooth, pleasant voice, a little distorted by the line. "Nogueira. I heard of the death in the village. My condolences." He gave it the right length of pause. "I will be brief. I have spoken to Lagos. They have authorised me to go higher." He named a figure. She wrote it on the wall pad out of habit, with the pencil on its string. It was a tenth above the last. "That is for signature, as before, to the notary's account. But I must be plain with you, Dona Ines. The board meets on the first of April. After the thirty-first, the budget goes elsewhere. I cannot hold it. I do not say it to press you."

"You are pressing me."

He laughed, politely. "A little."

"The signing is postponed, Senhor Nogueira," she said. "Again. I cannot tell you when."

There was a small silence on the line, with a click in it. When he spoke again his voice had lost a little of its gloss.

"Postponed again."

"There is a great deal to go through in the house."

"Of course." Another click. "May I say, Dona Ines, you must not think it is the old books. If the old books are what troubles you."

She did not move. "The old books?"

"I had thought, when I asked, in Faro. If you thought I ought to see them." He was talking easily now, glad to have found a thing that could be said. "I confess I asked because Senhor Mendes had mentioned them to me. Duarte Mendes. He was kind enough to speak to me, when we first took an interest in the area, some weeks before your grandmother passed. He said that old salinas keep old papers, and that old papers are a trouble. Claims, boundaries, a cousin in Brazil. He said a pan with a long book can spoil a sale, if the wrong person reads it. He meant it kindly, I think."

"He said that."

"A neighbourly warning." A breath. "I only wished to know there was nothing in them that would cost us both a year. That is all it was. A buyer's caution. I assure you I have no interest in your grandmother's accounts. Tell me they are tide tables and salt weights and I will never think of them again."

The pencil had stopped in her hand. Under the figure, without her knowing, she had drawn a line.

"They are tide tables and salt weights," Ines said.

"Then we understand each other. I will hold to the thirty-first. After that, I regret, I cannot."

"I understand."

She put the receiver down and tore the sheet from the pad and folded it small.

So there was that. Nogueira suspected nothing. He was a man with a leather folder and a cautious board, who had asked a plain question in a notary's waiting room, been told no, and not thought of it since. It was not he who wanted the book kept shut. He had only been told, by a neighbour with a pan next to hers, what would spoil a sale.

Some weeks before Benedita died. She turned that over, and set it down, and it stayed where she put it, and did not go away.

---

Rui came at four. She heard the yard pump struck on the left, two blows and a gasp of water, and went to the back door, and he was there with the bucket, in his work boots again and the short dark jacket still on over them, rinsing his hands.

"I did not mean to come to the door," he said. "I came to see to the pan, and I saw your lamp."

"I haven't lit it."

"No." He looked at the window, at the brass foot and the green bowl on the sill, cold and dry. "Light it, then. It is the day for it."

She struck a match. The wick took, and the flame stood up in the clear chimney, and the kitchen changed round it, the dresser, the blue-rimmed plates, the table. He stood on the step with the water on his hands and watched it burn.

"Will you eat?" she said.

"I have eaten." He did not come in. He wiped his hands on his jacket and then, as if he remembered what it was, on the trouser leg instead. "They gave me a plate in the yard. I could not."

"You were a bearer."

"I was asked." He said it flatly. "The others are old. They needed someone who would not stumble."

He looked past her at the stove. She understood he would go in the end without saying what he had come to say, and she could not think how to stop him, and so she said the thing that had been in her since the cemetery.

"The stone at the end by the gate. The plain one with the pot."

He was silent a while.

"That one is Graça."

"I thought it was."

"She is by the south wall because it is nearest the pan." He set the bucket down on the step. "You can see the pan from the corner. If you stand where the bay tree is and look along the bank, you can see the roof of my hut."

"Rui. I'm sorry."

"No. You have not asked why I stay." He said it without reproach. "The others ask. They think it is for the salt or the soup." He turned his cap in his hands. "When she was well she came down every morning, before it was light. From the house, with two buckets. She did not carry salt. She carried water. Fresh water, from the pump, in the two buckets, down the bank path to your grandmother's pan, to the hut, for the tea, and for the old woman's hands. Every morning, in all weather. Six years."

"Benedita's pan."

"Yes. It was a thing she did. It was a small thing and she would not be stopped." He put the cap on and took it off. "She is by the wall now, and I go down to the pan in the morning, and I do the work the way she would have done it. I do not know another way to go on. If the pan goes to the company, there will be a wire fence along the bank and a boy with a clipboard. They will not carry water to it."

The flame in the chimney leaned and stood.

"And if I sell it to Duarte?"

"He would let me work it." He looked at her directly, and she saw that he had thought this through, all of it, on the long walk back from the grave. "For a year. Perhaps two. Then he will want his own man there, and a younger one."

"You told me you did not know it all."

"I do not. I know what I have told you. I am not asking you to keep the pan for me. I am telling you why I am on it. It is different."

"It is."

"Then I will go down. The evening tide is making."

"Rui," she said. "Thank you for telling me."

He nodded once, as though she had paid him for a thing, and went out by the side of the house. She heard his boots on the bank path, going away from her, steady.

---

At dusk she took her coat and the bag and went out.

She had not decided to. She stood at the sink and found the day had left her one thing that would not wash off, a nail in a pillar and a pale square on a wall. She turned the lamp down to a bead, went out, shut the door and walked.

The light was going. It went out of the village from the bottom up, from the lower road first, then the lanes, and last of all from the top of the chapel's stone cross, which held it a minute longer than anything else. The marsh was grey and wide. A light came on in Lurdes's window as she passed, and a hand moved in it, and she did not look up.

The square was empty. Rain had left the stones shining, and her boots made a small sound on them all the way to the porch.

The chapel door was shut.

She put her hand on the iron ring of the handle and turned it, and it did not give. She leaned her shoulder against the studded wood, and it did not move. Above the keyhole, where the black key had gone in at dawn, a sheet of paper had been fixed to the door with four brass tacks. It was typed and neatly squared. The tacks went into the old wood like four small eyes.

She read it in the last of the light, with her face close.

*By order of the Churchwarden. The Chapel of Nossa Senhora da Luz is closed to the public until Easter Sunday, for repair of the roof and for the safekeeping of its contents. Services will be held in the parish church at Faro, by arrangement. Persons needing the sacraments should apply to the Churchwarden. D. Mendes.*

She read it twice, and then a third time, for the last sentence. *The safekeeping of its contents.*

Closed until Easter. Until the day the council opened the box, and counted it, and wrote it down. Until the fourth of April, the day after the village meeting. The chapel would sit locked, and everything in it that people had left, the widows' coins and the fishermen's tithes, would wait.

She laid her palm flat on the paper. It was dry. He had put it up under the porch roof, out of the rain, and chosen the tacks.

She had said nothing on the step at dawn, and he had taken that for what it was worth. Then he had come back with a typed notice and four tacks.

Duarte Mendes did nothing without a reason. She did not yet know this one. She knew only that the box had been taken from its nail, and that the door in front of her was shut by a man with a ring of keys.

Three keys to the chapel, once. The priest's, the sacristan's, Clara's. He had taken them on the paper of a council she had never heard meet. But a ring could be counted. A man who took three keys could hand one on, to a boy with a ladder, or to a daughter who opened the chapel for the cleaning women on Saturdays. Somebody had changed the marigolds that morning, early, before the rain.

She stood a long time before the door. The cross on the roof had lost the last of its light, and the square went blue, and then dark. The tacks were the last thing she could see.

Then she took her hand from the notice. She would go to the parish house in the morning. She would ask the sacristan, plainly and loudly enough for a deaf man, who held which key now, and who had held it before Duarte put out his hand on the step.

She turned up her collar and went home across the wet stones, with the notice at her back. In the window of the yellow house a bead of flame was still burning, where she had left it, and she walked toward it.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-09.md' <<'SIR_BOOK_EOF'
# Chapter 9: The keeper and the neighbour

The sacristan told her nothing she could use. The Churchwarden had all the keys now, he said, loudly, watching her mouth. The Churchwarden had a paper.

So she went to the gate.

The wind off the sea flattened the reeds and put salt on her lips. The bag hung across her chest, with the ledger, the key and the hasp in the fold of the tea towel. Rui had asked her to show the hasp to no one. She walked a mile with that promise and did not put it down.

Amadeu Pires was on the landing stage. His net was back on the post. It was a new net, or newly mended, the brown mesh pale at the knots, and he sat on his crate with the wooden needle and did not look up while she came along the planks.

"I have something of yours," she said.

"I have nothing."

"It was on a nail in the gate house, by the door." She knelt on the planks, unwrapped the cloth on her knee and held out the hasp with its paper tag. "Nov 74. My grandmother's hand. Whose lock was it?"

He looked at the tag. The needle stopped in the mesh. The wind lifted the cloth on her wrist, and he did not move.

He put out one finger, the nail split and black, and touched the tag at the crossed seven. Then he took the finger away as from a hot pan.

"Put it away. They can see this landing from the second bank." He nodded at the marsh, where there was no one, only a heron standing in a channel as still as a post. "Not here."

"Then where?"

He took up the needle again and worked a knot. When he spoke it was to the net.

"Your kitchen. After dark. Leave the back door on the latch." He pulled the knot tight with his teeth. "Do not come to the house. Do not send the boy. I will come."

She wrapped the hasp and stood. He did not say goodbye, and she did not wait for it. At the end of the planks she turned, and he was watching her back, and then he was not.

---

He came at nine. She heard the latch lift with a care that was almost a courtesy, and he stood in the kitchen door with his cap in his hand and his blue jersey buttoned to the throat. In the lamp his crooked nose threw a shadow across his cheek.

He saw the lamp in the window, the green bowl lit from within, and sat down at once on the chair that faced it, as a man sits when a place has been kept.

"She lit that every night," he said. "I used to see it from the bank, when I walked home late."

"Whose lock was it?"

He laid his cap on his knee. The hasp lay on the table between them, out of the cloth, the tag turned up.

"Mine," he said. "It held the pin on the winch drum, so no one could turn it who was not the keeper. One key. I wore it on a string." He touched his shirt. "That was a good lock. He needed a file and a quarter of an hour."

"Who did?"

"Duarte Mendes."

The name went into the room and the room took it.

"He had borrowed my door key on the Thursday," Amadeu said. "For the board. They were to survey the gate, he said, and he was on the committee. I gave it him. He was the Mendes. You gave it him." He looked at his hands. "At three in the morning on the Saturday, Benedita came to my door. She had not slept. She had heard a boat in the channel, a small one, with the engine cut and a pole. She said, Amadeu, someone is at your gate."

"Benedita."

"She would not go alone. I would not let her." He rubbed his thumb along the black nail. "We went down the bank path in the dark. There was a light in the gate house, a lantern, on the floor behind the shutter. We lay in the reeds on the dry side, she in her good coat. We lay there an hour. At four o'clock he opened the door."

"You saw him."

"I saw his face by the lantern. He went to the winch. We heard the pawl go over. We heard the chain run, and the gate lift." He stopped. "It was the ebb, you understand. A man might do that on any morning. A man might say the board wished it."

"And Benedita?"

"She stood up in the reeds. She walked down to him. I did not." He said it flatly, to the lamp. "I stayed on my face in the wet, with my cap in my hands. I heard her say, Duarte, what is this. And I heard him tell her. He said it to her quite quietly. He said the sea was coming and the surge would go through the third pan and the second, and the Mendes pans were the low ones, and if the water had a way out it would not be his."

"His pans."

"His pans." He did not look at her. "She said, And them? He said, The village will say it was the sea. It always has. He said, Go home, Benedita."

Ines found she had put her hand flat on the ledger bag where it hung on the chair. She took it off.

"And then?"

"She went home. I went home. In the afternoon the wind came." He turned the cap a quarter turn. "The rest you know. Everybody knows the rest."

"Why did you not shut the gate? You were the keeper."

"The pin was cut. The key was in his pocket. I was one old man." He shook his head. "When it was over there was no one to ask me anything. Not the board, not the priest. Not even she. She never said one word to me of it in twenty-five years. She nodded in the lane. That was all."

"At the Comporta Grande," she said. "I asked who had the gate on that day. You stood up. You said the tide was making."

"It was on the ebb."

"I know. I checked the tables."

"Of course you did." Something in his face moved, almost a smile. "I would have said anything that put distance between us." He looked at the lamp. "I stood at that gate at four in the morning and lay in the reeds and said nothing for twenty-five years. If the village learned that, they would not ask what Duarte Mendes had done. They would ask what Amadeu Pires had done. And they would be right. So I said the tide was making."

"And now?"

"Now the priest is in the ground." He stood, and put the cap on. "I have said it to you, in this kitchen, and I will say it again in this kitchen. I will not say it in the hall. Do not ask me that, Ines Faria. I am seventy-seven."

"I haven't asked."

"You will." He went to the door. He stopped with his hand on the frame, and the lamp gave his face one more moment. "Her coat was good wool. It was ruined. I have always remembered that, that she did not look at it."

The latch dropped behind him. She sat with the hasp in front of her until the lamp had burned a finger lower, and then she opened the notebook and wrote under the ringed question, *Who has a key?*, the name she had not said, and beside it the hour. *4 a.m., Saturday.*

---

She went to Lurdes in the morning with a loaf from the baker's van.

The yellow door stood open a hand's width, as it always did when the old woman was in. Inside, the kitchen smelled of camphor and onions, and Lurdes sat in the chair with the flat cushion, square to the window, her hair white, held with two grips, her pale eyes on the marsh. A blanket lay across her knees. She did not turn.

"You've brought bread."

"I've brought a question."

"Sit, then. It's the same thing."

Ines sat on the hard chair with the lemon oilcloth under her elbow. Through the window she could see the marsh, silver and wide, the gate far off as a grey tooth in the line of the bank. It had a clear sight of Benedita's house, the kitchen window, the sill. And of the road to the gate.

"On the night of the ninth of November," Ines said. "Nineteen seventy-four. What did you see from here?"

Lurdes took a long time. A fly walked on the oilcloth, and she watched that.

"I was forty-seven," she said. "My husband was on the boats. I was up with the stove. At four in the morning there was a light at the gate house. A lantern, small and yellow, behind the shutter. You could not see it from the lane. You could from here." She moved one hand on the blanket. "And I heard a boat. A motor, then no motor, then a pole going in. I know that boat. It was Duarte's, the green one. It has a cough."

"Did you tell anyone?"

"Who?" She turned her head at last. "Whom would I tell? Each one's husband owed money to a Mendes. I said to myself, It is the board. I said it all that day. I said it at night in the chapel when they brought the doors in." She stopped. Her pale eyes went back to the window. "Your mother was on the fourth door. I closed her eyes."

The fly rose and settled again. Ines did not look at it.

"I have sat here ever since," Lurdes said. "Twenty-five years, at this window. They think I watch for the weather, or for Benedita's visitors. I watch the road to the gate. I watch to see if anybody from the village goes down to that gate house again, after dark, with a light." She nodded at the marsh. "And I watch her window. I watched hers every night. I thought, As long as the lamp is lit, she is still keeping it."

"Keeping what?"

"Whatever she kept." Lurdes shrugged. It lifted the blanket and let it down. "She did not tell me. We said it was the Lord, in the lane. But I watched her light, and she watched mine, and in twenty-five years neither of us once drew a curtain."

Ines took the hasp out of the bag. She had decided not to, and she did it, and laid it on the oilcloth. Lurdes looked, and did not touch it.

"That is from the gate house," Lurdes said.

"Yes."

"Then somebody has been in it." She was quiet. "I saw the light there three weeks ago. I told myself it was Pires."

"It was not Pires."

"No." She nodded slowly. "I thought not. He walks differently."

The old woman closed her hand over the edge of the blanket. She had something more, and Ines waited for it.

"The lamp," Lurdes said. "You wondered who filled it."

"There was a finger of oil in it. And three matches burned on the sill."

"The first night after the funeral. Hers." Her voice held level. "I came across at dusk with my own can. I saw the house dark from my window." She stopped, and chose again. "I could not let it be dark. I filled the bowl. I struck three matches because the first two went out in the draught. I put them on the sill, in a row, because I did not want to leave them on the floor. Then I turned the wick down and went home." She looked at her hands. "I wished only that the window would not go black. That is a foolish thing at my age."

"It is not."

"I have kept a light on that window for twenty-five years in my head. I could not see it end."

Ines thought of the green bowl, the finger of oil, a neighbour's can set down on a sill in the dark.

"I'll keep it filled," she said.

"I know you will." Lurdes turned back to the window. "You came for that. I knew it when you took the key."

---

Duarte Mendes came at three, with a basket of lemons.

He knocked at the front door, which no one used, and Ines went through the dim front room and opened it. He stood on the loose step in his jacket and no tie, his silver hair combed and his pale eyes mild. The lemons were from the tree in the tub. He held out the basket with both hands.

"For the table," he said. "Clara thought of it."

"Come in."

He came in as far as the kitchen. He took in the room in one slow sweep. His eyes did not stay on the table. She had put the bag on the chair behind her.

"A hard week," he said. "You have been very good to the old priest. People have noticed."

"He was kind to me."

"He was kind to everyone. It was his weakness." He smiled. His thumb ran along the edge of the basket's rim, once. "I will not keep you. It is only that I am a man with a deadline too, and I spoke to Senhor Nogueira in the street. He says Lagos is higher. I understand they have gone up a tenth."

"Yes."

"Then I will go up a fifth." He named the figure plainly, as he might have named a sack's measure. It was a good deal more than Nogueira's. "Not in a year, not by instalment. On the day you sign, at Dr. Figueira's, into your own hand. I do not need the pan, Ines. I have pans. But I would like it to stay in the village. That is all it is."

"It is very generous."

He set the basket on the dresser. "And of course Rui Matos would be looked after. His shed, the lease, all of it. I mention it as a courtesy. I know you have grown fond of him. It would be a pity if the arrangements of a nine-year tenant were thought to depend on who owned the next pan. They would not."

She said, "I had not thought they did."

"No." He looked at her. For an instant the pale eyes went the colour of the lit window behind her, and held. "I would never have said so."

He went to the door. Before he left he put out his hand, and she took it. It was large, warm and soft, with the pale band on the third finger where a ring had been. Its pressure did not change at all.

"By Friday would be kind," he said. "The thirty-first is Wednesday week. A man should not have to ask twice."

"I'll tell you when I know."

"That is all I ask."

When he was gone she stood with her hand open in front of her. Then she held it under the tap. The lemons sat on the dresser, bright as lamps.

---

Clara was at the pan at dusk.

She stood at the table by the hut, where the raked salt was heaped in grey cones to drain, in her black dress and a man's old jacket. She had brought a flask. She held it out with the cup unscrewed, and Ines took it, and drank. Tea, with sugar, and something in it.

"My father came to you," Clara said.

"With lemons."

"I told him not to." She did not smile. "He asked what I thought you needed. I said a day without him."

Along the bank Rui's hut showed dark, and the new tin clock behind it ticked, small and fast.

"Clara. Amadeu Pires told me last night what he saw on the ninth of November. He named your father."

Clara said nothing. A little salt had fallen from the cone and she pushed it back with the side of her shoe.

"I want the chapel key," Ines said.

"You know I can't."

"You hold one. He has taken the others, but he has not taken yours. I have seen it."

"He has not asked for it yet." She said it low. "He thinks I would give it him if he did."

"Would you?"

Clara looked at the water in the channel. It lay flat and brown, with a line of foam where the wind had pressed it to the bank.

"My father came home at dawn that day," she said.

Ines was still.

"The Saturday. The ninth. I was sixteen. I was up because the kettle had been left on. He came in the back door, in the half dark, and he did not put the light on. His boots were wet to the knee. He took them off in the passage and stood them on the newspaper, and I saw the water run out of them. I thought, It is only the marsh." She turned the flask in her hands. "Then he went upstairs. He did not eat. That afternoon the rain came. I have remembered the boots every day since. I did not know I was remembering them until the night you said, A man with a key."

"You never said."

"To whom?" It was Lurdes's word, nearly. "To him? He has never once mentioned that day. We have never had a Saturday in that house when the ninth of November was a date."

"Then give me the key."

"No." Clara's voice was perfectly steady. "I will not. He is my father. I have kept his house and made his soup, and if you go in that chapel with my key, it is I who gave him away." She held out her hand for the flask. "Do not ask me again. I will not say yes. I'd have to know what you were looking for, and I do not want to."

"Clara."

"Go home, Ines."

She went up the bank in the dusk, a tall woman in a man's jacket, and did not turn. Ines stood by the heaped salt. The tea in the flask cup had gone cold.

She worked an hour in the last light because she could not go in, raking the clay. When it was too dark to see the lines of the floor she leaned the rake against the hut and went to the table for the sack of salt she had meant to carry home.

There was a lump of salt on the pan table, the size of a fist, grey on the side where the damp lay. It sat in the middle of the boards where no one set anything. She moved it to put the sack down.

Under it lay a long black key with a faded green ribbon looped through the bow.

She did not pick it up at once. She stood with the dusk coming up the channel and the clock ticking behind the hut, and she listened for a step on the bank, and there was none. Clara had gone up the path with her hands empty. She must have put it down while Ines had her back turned, with the tea, with the flask. Or she had come back.

She closed her hand on the key. It was cold, and it was heavier than it looked, and the ribbon was damp.

Then she put it in the bag with the ledger, and the hasp, and the other key, and shouldered the strap, and turned toward the chapel.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-10.md' <<'SIR_BOOK_EOF'
# Chapter 10: The donation box

She did not go to the chapel then. A key in a bag at dusk was a thing that could be seen from a window. She went home by the back lane, lit the lamp, set it in the sill, and sat down at the kitchen table with the ledger open and the long black key lying on the oilcloth beside it.

Father Aurelio's words had been in her head for three days. *Where people leave what they can spare.* She had taken it for a figure of speech, the way the old took everything. She turned the pages back instead.

The Sundays were all there. A *D* in the date column, and in the margin a small sum. Twenty-five escudos. Twenty. Thirty on a feast day. *Luz*, in the upright hand, with the crossed sevens. She went back through 1973 and 1972 and 1971, and the sums did not change. Every Sunday for twenty-four years, before the flood, the same coins to the same name. After it, they went on. Only the tenth of November had none.

Her grandmother had not paid a tithe. She had not signed a list. She had put what she could spare into something that took it without writing her name.

A slot in a lid. The pillar, the nail, the pale square of plaster. Someone had taken the box down, someone who knew, or feared, what a box was for.

She put the key in her coat. The lamp stayed lit.

---

She went at eleven. The village had gone in. Lurdes's window was lit, as it was always lit, and Ines went the long way, by the wall of the cemetery, keeping to the shadow of the bay tree.

The notice hung on the chapel door with its four brass tacks. She read it again by the torch from Benedita's drawer. *For the safekeeping of its contents.* The long black key went into the lock as if it had been fed oil that morning. It turned with a sound like a knuckle. She went in and shut the door behind her, and stood with her back against it.

Wax and wet wool. The torch made a coin of light on the floor. She walked it up the wall to the pillar.

The nail was bare. The pale square was bare. A little dust lay in the groove along its lower edge, and nothing else.

So she went forward past the benches, past the third one where Clara kept a place, to the altar rail. Behind the altar, a low door with a curtain. The vestry was a room the size of a wardrobe: a surplice on a peg, a stack of linen, and a press of dark wood against the wall with two doors.

The press was shut. Across both doors, from handle to handle, ran a cord. Where the cord met the second handle someone had dripped red wax and pressed a seal into it. She brought the torch close. A small round device, a tower and three waves. Beneath it, on a card tied to the cord, in a typed line: *Sealed by the Council. D. Mendes, Churchwarden.* And under that, in ink, a date, the morning Father Aurelio died.

So that was where the two hours had gone. A man did not take three keys before breakfast for a roof. He took them for what stood in a press. Duarte had had the sacristan carry the box across the floor at his word, into the press, before ever the funeral, and had pressed his own red wax council seal on the cord, while she stood outside in the cold, thinking of a dead man's hand.

Three keys: the priest's, the sacristan's, Clara's. He had taken every one of them that same morning the priest died, all within two hours, to make sure the sealed box stayed shut. The chapel shut until Easter, the box in the dark, the keys in one pocket.

She put her thumb on the wax. It was cold and slightly tacky, as if it had taken the cold of the room and given none back.

She broke it.

It cracked in three, a clean dry sound in the small room. The cord fell slack. She opened the doors.

The box stood on the lower shelf. It was smaller than she had pictured, the size of a bread bin, iron-bound at the corners, black with handling, with a slot in the lid as narrow as a razor. A wire had been twisted through the hasp. She lifted the box out, and it was heavy with coin, and she set it on the linen chest and untwisted the wire with her fingers.

Inside, the coins lay in a dark drift, years of them, copper and nickel, a few folded notes gone soft. The inside of the box was lined in green cloth, tacked at the edges with brass studs. It was the kind of cloth used on a card table. It had gone grey where hands had reached for it.

She put her hand in and swept the coin to one side. The cloth on the floor of the box was worn and flat. She ran her palm along the walls. Nothing. Then up under the lid, where the lining had been turned over the inside edge. Her fingers went along the underside, and there, at the left, they stopped.

A seam. Small, close stitches under the cloth, a hard line that did not belong to a card table. Someone had sewn the lining shut over something flat.

She had no knife. She had the bag. She took out the hasp from the gate house, and with the burr on its cut end, the burr that Rui had said was pushed toward the plate, she picked at the thread. The stitches were waxed and fine, and they came out one by one, and the lining opened on its own fold like a mouth.

A page lay in it, folded in four. The paper was thin, ruled in faint blue, and a ragged edge ran down one side. She did not need to unfold it to know where that edge fitted.

She carried the torch and the page to the vestry table, and laid the ledger beside it, and put the stub against the edge. It went into the tear as a key goes into a lock. The fibres met, even the curl in the corner. At the top of the stub, the tail of a letter. On the page, the long stroke of a *9*.

She unfolded it. The hand was upright and small, and the sevens were crossed.

---

*Saturday 9 November 1974. Written Sunday night in the chapel, for the book, at the table by the vestry, because I will not be asked and will not have it said that I did not.*

*At three in the morning I heard a boat with no engine in the channel. I went to Amadeu Pires and we lay in the reeds an hour. At four Duarte Mendes opened the door of the gate house and worked the winch and lifted the Comporta Grande on the ebb. I stood up and went to him. I said, Duarte, what is this. He said it was to save his pans. He said the sea was coming and the Mendes pans were the low ones and the water must have somewhere to go that was not his. I said, And them? He said the village would say it was the sea. He said, Go home, Benedita.*

*I went home. I did not shut the gate. I had not the pin or the key. By ten past seven the channel stood in my pan and the water was on the shelf of the hut, and the clock stopped. I was on the bank road from five, knocking at the low doors, and some opened and some did not, and at the chapel after midnight Aurelio gave me a pencil and I held the lamp for him while he wrote the names.*

Ines stopped reading. She read the first paragraph again with her finger under it. The gate lifted at four on the ebb, the channel in the pan by seven ten, and the sea not over the sill until twenty to nine. The page did not argue with her water record. It stood under it like a floor.

She took the hasp from the bag and turned its tag to the torch. *Nov 74*, in the gate-house hand. The cut end was bright where the chain had been severed, and the page said the same: the gate opened at four by a man's hand, and the chain and lock not hers to shut. Tag, cut and page agreed on the month and the year, and on whose lock it had been.

She turned the ledger to the eleventh. *Hut: water to the shelf. Clock stopped 7.10.* The same hand, in pressed pencil, and nothing else for the week. Now she saw why. Her grandmother had written the one thing she could write in the book without writing the other. Levels. Measures. Things that would stand even if the page were taken.

She read on.

*Monday Duarte Mendes came to my door in his good coat and did not come in. He asked if I kept the pan's book. I said I did. He said a book can be lost in a flood as easily as a clock. He said a woman alone on the fourth pan needs her neighbours. He looked at my channel gate, the one that gives the way through to his. He said, You will not need to write about Saturday.*

*I tore it out that night. I could not keep it in my house. He is a man who would know where. I took it to the priest's back door and gave it into his hands, and said, Keep this dry. Aurelio wept. He did not ask what it was. He said, I will put it where no one will look and no one will stop. I said, Not for me. For them.*

Ines read the earlier sentence again. *I held the lamp for him while he wrote the names.* The pencil had gone down the right column in this woman's light, to the eleventh.

*The Sunday I wrote Pan flooded and nothing more. I put no coins in the margin because the only coins I had that day were the ones I could not spare. I drew a line under it. The book is the pan's memory and I will have no hand in it but mine. If a page can go, a figure can be changed. If a figure can be changed, the water has no witness. The levels are the proof of the hours, and the page is the proof of the man, and I will keep the one in my kitchen and give the other to the Lord's keeping, since there is no one in the village I would trust with it. I will say what I saw. If I am asked.*

*Nobody asks.*

---

The page was written on both sides. On the back, the ink changed. It was not a day's writing, or even a year's. It was a column of short lines, each in another pen, each a little less steady than the last.

*1976. Winch greased. Lock oiled.*

*1977. The same.*

Down the paper, winter after winter, in two lines apiece, as another woman might have marked her saints' days. She had walked down the bank path every winter for twenty-two years. She had gone in with a tin of grease and the key from the biscuit tin, and rubbed the drum, and wiped the pawl, and worked the winch a quarter turn to see it was free. Every year the same lines, and under the last of them, in the pencil of her last winter, a hand that shook:

*The gate can be worked. It can be worked by one old woman. I have kept it so that no one may say it jammed.*

So the flattened path through the nettles was hers. The grease was hers, and the oiled lock. She had hung the hasp on its nail with its tag and left it there, for years, in a place no one went.

Under the last line a half-sheet had been pinned, the pin bent flat to the page: blue ink, a priest's cramped round hand.

*Benedita died on the 21st of February. The sacristan tells me the chain at the gate has been cut, and the old lock hung back on it to hide it. I know whose man did that. He was looking for this. He has asked me twice since Christmas what the box holds, and I told him the roof, and bread for the poor. I think he does not believe me. If I die first, he will take the keys. I have sewn this back as it was. I am a coward. I have been a coward for twenty-five years. Let God forgive me, and let her.*

*When I said to the girl, Do not dig, I meant the ground we stand on, which is the peace of this village. I kept it by hiding this. I should have let her keep what she saw. She saw it with her eyes. It was hers.*

So that was the soft ground. Not the grave, and not the sea. Eleven families who had agreed to call a man's choice weather, and a priest who had held the page and the peace in the same two hands, and had never been able to put down either.

Then she saw the date.

*The 21st of February.* On a calendar in a kitchen, the small cross. She had thought it some neighbour's mark for the day the old woman died. At the foot of the half-sheet, under the priest's hand, one more slip was pinned, a line of pencil no longer than a finger, in a hand that had a week left.

*Sunday 21st. After Mass I will go to the box myself and take it out and carry it down to the hall. Padre, do not stop me.*

The twenty-first of February had been a Sunday. Benedita had meant to walk into the chapel with her coat on, in daylight, put her own hand in the lining, and carry the page out of the box and down the lane to where people stood. She had crossed the day herself, on a calendar, in a kitchen where no one saw. She had gone to bed on the Saturday. In the morning Lurdes had come with the bread.

The cross was not a mourner's. It was a promise.

Ines folded the half-sheet over the page, and the page into four. She did not put it back.

She pressed the lining down over the open seam, smoothed the coins, twisted the wire loosely through the hasp, and put the box back on its shelf. She drew the doors shut and laid the cord across. The wax lay in three pieces on the floor of the press, and she could not mend it. A man coming for it at Easter would see a cord and no seal. She left it so.

She opened her notebook on the vestry table, to the line she had ringed in the gate house. *Who has a key?* Under it was the hour, and a gap where the name had been that she had not said. She wrote it now, in capitals, plain, where the torch fell.

DUARTE MENDES.

She wrapped the page in the blue-striped tea towel with the ledger and the hasp and the other key, and shouldered the bag.

---

Someone was sitting on the front bench.

The torch found a hand first, then a dark sleeve, then a man's old jacket. Clara did not move. She sat as she must have sat on a thousand Saturdays when the cleaning women had gone, with her hands between her knees and her back to the door.

"You came in with my key," she said.

"It was under the salt."

"Yes."

Ines lowered the torch so that the light lay on the floor between them. She walked up the aisle and stopped at the end of the bench. She could smell the damp on the jacket, the same salt that was on the key.

"Why did you leave it there?"

"I did not leave it." Clara spoke to the altar. "I put it down. You were drinking the tea. I put it on the table and I put a piece of salt on it, and I went up the bank and did not look. I told you I would not give it to you." She stopped. "Salt is nobody's. It lies on the pan table and anyone takes a piece. If he asked me where I had put my key, I could say, I think I lost it on the pan. I would not be lying. I did lose it. I wanted to be a woman who lost it."

"And if I had not looked under it?"

"You always looked under things. You looked under every stone in the marsh when we were nine." She turned her head at last. In the dark her face was only a pale shape, and the white strands above her ear. "Did you find it?"

"I found it."

"Is it what you wanted?"

"It is what she wrote."

Clara was still for a long moment. The wind came and tried the chapel door and went away. Somewhere under the roof a tile ticked.

"Do not read it to me," she said. "I will hear it with the others. I cannot hear it twice."

"I won't."

"Is it his name?"

"Yes."

Clara closed her eyes. She sat so for as long as a person takes to count slowly to ten. Then she stood, and took Ines's wrist, the one that did not hold the torch, and her grip was cold and dry and hard.

"The box," she said. "He had the sacristan carry it. That morning. I saw them from the window of the sacristy. I saw it go past under the cloth, as if it were bread." Her mouth moved. "I thought, It is only the coins. I washed the cups."

"You did not know."

"I knew where I was standing." She let go. "Go out the door by the vestry. The lock on the front sticks, and he will hear it. I will lock behind you with the other."

"Clara."

"Go home."

Ines went out through the vestry, past the shut press with its slack cord, into the sacristy yard and the cold. Behind her the old lock turned.

She stood a minute under the bay tree at the corner of the wall, where a dead man lay in new earth, and put her hand on the bag.

Now the gate house had its sense. The winch was a woman's winter work. The chain was the other thing. Three weeks ago, in the days before Benedita was buried, a man had gone down the bank path at night with a light, cut the iron, searched the one room for what a dying woman might hide near the gate she had watched, found a bench, a rope, a nail, and gone away. He had hung the old lock back to hide that he had been. Lurdes had seen the lantern and said, It is Pires, and then, He walks differently. It was Duarte's man, with a light, looking for the page. It had never been in the gate house. It had lain in a box under a slot where a hundred old women put their coins, and a man who had never been a poor woman had not thought to look there.

Beyond the wall the marsh lay black and wide, with the gate far out as a darker block. Two lights stood on the lane: Lurdes's window, and, three doors along, her own, the green bowl burning where she had left it.

She walked home toward them with the page against her ribs, and did not take the back way.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-11.md' <<'SIR_BOOK_EOF'
# Chapter 11: The offer

Rui was already in the beds when she came down the bank in the grey of Thursday morning, bent over the rake with his cap pulled low. He heard her boots on the planks and did not look up. The head of the rake went on drawing its smooth line through the clay.

She set the bag on the pan table and waited until he reached the end of the strip.

"I asked you once about the ledger," she said. "You stilled. You took a short stroke, and then a shorter one. I saw it."

He stood the rake on its head and held the shaft with both hands, the way a man holds a rail on a boat.

"I did," he said.

"Tell me what you knew."

He looked at the water in the bed. It was a long time before he spoke, and when he did it was to the water. "I knew she kept a book. I never saw inside it. When I came into the kitchen she laid her hand on it, or put it in the drawer, and said it was the pan's memory. I knew she had a key in a tin and went down the bank every winter at dusk with a tin of grease, and came back with her hands black. I thought, She is seeing to the gate. I did not ask what gate." He turned the shaft a quarter in his palms. "I knew that when you said *ledger* in this pan I had a roof, a shed and a debt, and a man who could take the three on a Monday. So I stilled. That is all I knew. I do not know what was in it."

"And the padlock on the green door?"

"New brass, in the winter." He nodded at the shed behind the hut. "In December I walked Benedita down to the gate in the barrow, because her legs were gone. Duarte's foreman saw us from the third pan. In a week the old lock was off my shed and that one was on, and Duarte had the only key. He came down himself and said it was for the thieves. He wished me to know the lease could be closed on me. I have not opened that door at my own hour since."

Ines looked at the rake. The pale hollow lay a finger-width from his left hand. His palm was too broad for it.

"This," she said, and put her thumb into it. "It is not hers. It is not yours."

"No." He watched her thumb. "It was Graça's. She raked this pan beside Benedita, the last years, when Benedita's wrists would not take the weight. She raked it until the week she died." His voice did not change. "Then I took it up, and I did not touch her place."

The hollow fitted Ines's thumb. It had been made by a smaller hand than hers.

"And the clock," she said. "The tin clock behind the hut. It was not there before."

"It is new." He pulled his cap off and put it back. "The old one, the plum-coloured one, I took home to keep it safe, the day she was buried. It is stopped at ten past seven. A man looking for what Benedita kept would look in the hut. So I hung a new one on the nail, and no one noticed." He took a breath. "And I begged you to show the hasp to no one. If Duarte learned her key was found, he would come for the book, and for you."

She believed him. The new clock ticked behind the hut, a thin quick sound, like a bird.

"I have found the page," she said.

He did not move.

"It was in the box at the chapel. Sewn in the lining." She kept her voice flat. "It is her hand. It names Duarte. He opened the gate at four, on the ebb, to save his own pans."

Rui put the rake down in the clay. He did it carefully, the head flat, as he would lay down a sleeping child. Then he took off his cap and stood with it in both hands.

"Graça used to say Benedita watched that gate the way you watch a pot," he said at last. "I will fetch the clock."

---

Duarte came at three, in the jacket with no tie, walking down the planks as if the bank were his own garden. He had Jaime with him, the foreman from the third pan, a heavy young man with a clean cap, who stopped by the hut and looked at the sky.

Ines was at the pan table with the rake across her knees. Rui stood in the hut door with the plum-coloured clock in his hand, its hands fixed at ten past seven, and did not put it away.

"Good afternoon, Ines." Duarte's eyes went to the clock and came back. They were pale and mild. "Rui. I will not keep you." He took a folded paper from his pocket and did not open it. "As churchwarden I went in this morning to see to the roof, and found the council seal on the donation box press broken in three. It was put there in the name of the village." He looked from her to the rake. "The coin was not touched. So it was not a thief."

The thumb of his left hand moved along the rim of the cup Rui had left on the table, up and back, up and back, as if the cup had an edge on it. The hand was large and clean. The pale band lay on the third finger as it had lain on the stem of his glass, a strip of white skin as wide as a matchstick where a ring had been. The nails were pared. There was no crack in the palm, no thickened pad at the root of the fingers, no seam of black in the creases. Her own hands, a week at the rake, told her what hands should look like. These had never worked a pan. They had only owned one.

"I wondered whether you knew anything of it," he said.

"I know it was kept shut," said Ines.

"Ah." He smiled. "Then we understand each other, and I can come to the point." He set the paper on the table. "My offer yesterday was too small. Three times the price of the pan, in cash, on signing, into your own hand. And the debts of Rui Matos to me are cancelled, every escudo, on the same day, so that he may work whatever pan he likes with no paper hanging over him. That is generous."

Rui said nothing. The clock hung in his hand.

"For the pan," said Ines.

"For the pan." The thumb stopped. "And for the page."

Nothing moved on the flats.

"I said nothing of a page," she said.

"You said there was a book." He did not look away. "Aurelio told me. In January, when he was already ill. He said Benedita meant to put her page where I could not reach it. I asked him what page, and he blessed me and said nothing. It was why I spoke to the buyer's man, Nogueira, weeks before she died. A pan with a long book can spoil a sale, if the wrong person reads it. I took a precaution. Is that so unreasonable?"

He had said it lightly, as a man hands over a coin too small to count. Then he heard it. She saw the stillness go through his face and saw him put it away.

"No," Ines said.

"No, it is not unreasonable?"

"No, I will not sell it to you." She stood, and the rake stood with her. "Not for three times. Not for ten. And I will not take the page's price off Rui's back."

Duarte nodded as if she had named a figure.

"My offer stands until tomorrow, Friday, as I said. I will wait for your word." He put the paper back in his pocket and walked up the planks, and Jaime went after him, and at the bend of the bank the foreman looked back once.

Rui set the clock on the pan table beside the cup.

"They will try to take it from you," he said. "At the cooperative office they have a machine that copies paper. If you will trust me with it an hour, I will have it copied twice and bring it back before dusk."

"The lease," she said.

"The lease is gone already," said Rui. "He said so. I may as well be useful."

She took the page from the tea towel and put it into his hands, folded in four. He put it inside his shirt, against his skin, and walked up the bank with his cap pulled low.

---

Clara came at dusk. She came to the back door and was in the kitchen with her coat still buttoned and her face white under the cropped hair.

"I have been at the house," she said. "I told him what you found."

"What did he say?"

"Nothing." She put her hands flat on the oilcloth. "He was in the office. I stood in the door and I said the box, and the page, and his name. He washed his hands in the basin by the window, one and then the other, a long time. Then he said, *Your supper is on the stove, Clara*." Her mouth moved. "He did not look round."

"I am sorry."

"Do not be." She did not sit. "I will not stop you. I came to say it before you hear it from anyone. Whatever you do with it, I will not stand in the road."

"Clara. At the pan, when I said his name. You went without a word."

"I had known since the hall." Clara looked at the lamp in the window, burning. "The night of the supper. You put the bag down on the chest in our hall, and I touched it, and I knew by the weight that it was not tide tables. I knew she had written something, and that it was against him, because there was nothing else in this village he had ever minded. I came to the pan to tell you to leave it alone because I thought, If she leaves it, I can go on. And when you said a man with a key, I could not stand in the sun and hear you say my father's name. So I walked. That is all it was."

Ines poured tea into two cups and pushed one across. Clara drank half of it standing.

"His hands," Ines said. "The ring."

Clara set the cup down. "He wore it every day of my life until the flood. My mother's ring and his, he said, two and one. The Monday after, he did not have it on. He told her he had lost it in the water. She asked him what water, since he had been in the warehouse." She turned her own bare hand over. "He has washed his hands ever since. Every hour, when I was a girl. He told the doctor it was the salt. And the man with the light, the one who cut the chain at the gate, is Jaime Sousa. He works the sheds. I saw him go out of our kitchen door with a lantern three weeks ago, the night before they buried your grandmother, and my father's coat over his arm. I did not ask."

"I will not ask you to say it in the hall."

"Do not ask," said Clara. "I will be sitting there."

When she had gone the tea was cold in the cup. Rui came at nine with the copies in a long envelope and the page folded in his shirt. The envelope smelled of the machine, and the cooperative's stamp was on its flap.

"After hours, with the caretaker's key," he said. "Duarte sits on the board. If he hears, the lease is the least of it."

He put the page in her hand. It was warm.

---

She went to the chapel the next morning at first light, before the cleaning women could come. She went round the side to the wall right of the porch.

The slab was pale and wet, the size of a table-top. *9 November 1974. The sea took them.* The names ran in two columns. She read down the left. She read down the right, past the ninth, past the tenth, to where her eyes had always stopped.

The jam jar stood under it, with the marigolds new and orange, still beaded.

She stood with her hands at her sides.

"Leonor Faria," she said.

Her voice was smaller outside than in her head. The wind took the end of it.

"Leonor Faria," she said again, and heard what it was. A name, said at the usual pitch of a name. She had her mother's mouth around the *r*.

She put her palm flat on the stone, over the cold letters. Somebody had washed them. No dust lay in the cuts of the *F*.

She did not say what she had meant to say. She said, "I have it. I will read it where they can hear."

The stone gave her back nothing. But the words were out and there was no taking them in again. She would read the page at the meeting.

"You are early."

Lurdes was coming round the corner of the porch with a jar of water and a paper cone of marigolds, in the camphor coat, one hand on the wall. She did not look surprised.

"It's you," said Ines. "The flowers."

"It was never anyone else." Lurdes bent, with a hand on her knee, and tipped out the old water. "Twenty-five years I have wiped the stone with a cloth on Saturdays, and set the jar. Benedita came herself, Sundays, before her legs went. We didn't speak of it. She would see the cloth was wet and know." She filled the jar, stem by stem. "I changed them the morning the padre died, because the old ones had gone black. And early on the day we buried him, before the rain, I came again. I wanted them fresh for him."

"You were here before the rain."

"I was here before the sacristan. On the funeral morning, early, I stood by the corner with this can and watched through the door. The press was already corded, and I saw the sacristan go in to see it was shut, with Duarte at his back giving orders. I had seen the rest two days before: Duarte pointed, and the sacristan took the box from the pillar, in a cloth, and carried it out of the nave into the vestry press, under his orders." She straightened, slowly. "I had never seen that box leave its pillar in my life."

"And Benedita."

"You want her face."

"Yes."

Lurdes stood still with the empty cone in her hand. "The notary asked me only the hour. He wrote the hour." She looked at the marigolds. "I brought the bread at half past seven. She lay on her back with the sheet drawn up and her hands one on the other. I thought she was sleeping." She stopped. "She had the face of a day's work done. Her mouth was easy. There was nothing in it left to say. She had died at peace, like a woman who has put down a sack at the door."

"The page was hidden."

"Then that is what the face told me." Lurdes turned her pale eyes on her. "The face of one who had put the thing where no one could reach it, and the lamp filled and trimmed, the matches set by, all ready for dusk. She had everything ready. She meant to light the lamp that night, and carry something out of the chapel on Sunday, and be done. I knew she had a thing in her. Twenty-five years of lamps. I thought she would tell me in her own time."

Ines took the older woman's free hand and held it, the knuckles rough as bark.

"I know what it was," she said.

"I thought you did," said Lurdes. "You have her walk."

---

A little before ten she went to the warehouse.

Rosa, the office girl, brought coffee she did not drink. Below the glazed office the boys dragged pallets over the concrete with a noise like slow surf. Duarte sat with his hands on a blotter. He did not rise.

"Your answer," he said.

"No." She stayed standing. "To the three times, and to the debts, and to the price of the page. The pan is not for sale to you."

"Then to Sal do Sul."

"I have not said so." She put the envelope of copies on his blotter, one sheet showing, her grandmother's upright hand and the crossed sevens. He looked at it. His face did not alter, but the thumb of his left hand went to the place where the ring had been and turned there, once.

"There is another copy," she said. "And the page itself is in a place you have not thought of. I will read it at the meeting on the third."

"A pan is a heavy thing for one woman." He folded his hands. "I wonder how it will be with the lease on that shed when it comes due. I do not like to be hard on a widower." Then he smiled. "Good morning, Ines."

She took the envelope back and went down the stairs between the stacked bags and out into the light.

Rui was at the hut with the rake when she came. The two clocks hung on the shelf side by side: the new one, still ticking, and the plum-coloured one, stopped. He had put it back on its own nail.

"I know what he said," Rui said. "I could see it on you."

"What lies behind it? You said you did not know it all. You know this."

He leaned the rake on the post. "Graça was sick two winters. The hospital in Faro would not wait. Duarte lent me the money unasked, and paid for the stone on her grave, and I signed a note. It says I owe it on demand, and that the lease may end the day I am behind. He keeps it in the safe at the office." He did not look at her. "He lent it for her. I do not forget that. He can do a kindness and a harm with one hand."

"He can call it in."

"He can. Then I will go to my sister's in Tavira and work for wages." He lifted a shoulder. "I would rather have the page read."

Ines took the rake from the post. The shaft was warm from the sun. She set her left palm on the black wood beside the pale hollow, then slid it into the hollow itself, where another woman's hand had worn the grain smooth. It fitted if she closed her fingers a little.

She walked out into the bed and drew the head toward her through the clay.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/manuscript'
cat > 'books/the-salt-ledger/manuscript/ch-12.md' <<'SIR_BOOK_EOF'
# Chapter 12: The meeting

Ten o'clock came and went on Saturday the third of April with Ines at the pan. The signing was set for that hour in Faro, at the notary's long table. She heard the church clock strike it across the marsh and went on drawing the rake through the clay. Nobody rang. The day went on being a day.

At half past five she washed her hands at the pump and put on the dark dress she had worn to the funeral. The page lay in the tea towel in the bag. She carried the bag across her chest, the way she had carried it since the gate house, and walked up through the village in the low gold light.

The hall stood behind the square, a long room with a tiled floor and a table on a low platform. By ten to six the benches were full, one person to a household, as the notice said, and men stood along the walls with their caps in their hands. A fan turned on the ceiling and moved nothing.

Duarte sat at the table with the Junta, in the black suit he had worn for the eulogy, his silver hair brushed dry. His hands lay on a folder. He nodded to her as she came in, the way a man nods to a customer.

Clara was on the third bench from the back. She had kept a place there, and she did not wave it. Ines stopped at the end of the row.

"Is it taken?"

"It's yours," said Clara.

Ines sat. Rui stood against the back wall by the door, his cap in his hands. He did not look at her. Lurdes sat two rows ahead in the camphor coat. Amadeu Pires was not on any bench. He stood at the far wall under the window, cap pulled down, blue jersey buttoned to the throat, and looked at the floor.

---

They began with the sluice. The man who held the Junta's chair read the proposal in a flat voice: the old Comporta Grande to be taken down and rebuilt in concrete, funds from the regional board, the work to be led by the churchwarden, who had the contacts and the means to advance the first sum. A map was pinned to a board. Duarte rose and spoke for ten minutes. He spoke well. He said a village that keeps its door must keep its gates. A few heads nodded along the benches.

Then the chair said that any household with a word might speak before the vote.

Ines stood up.

The scrape of the bench was loud. She felt Clara rise beside her, a second sound, and did not look round. Clara's shoulder came to rest an inch from her own.

"I am Benedita Faria's granddaughter," said Ines. "I keep her pan now."

She had not known she would say that until it was said. Along the benches faces turned, and she saw Lurdes put a hand flat on her coat.

"I have a page to read," she said. "It was written by my grandmother on the night of Sunday the tenth of November, 1974. It was torn from her ledger the next day. I found it in the lining of the chapel's donation box, where Father Aurelio kept it dry for twenty-five years. It is her hand. You all know her hand. The fish merchant's receipts are in it, and the Sunday coins."

No one spoke. At the table, the chair looked at Duarte. Duarte did not move.

She took the tea towel from the bag and unfolded the page. The blue ruling showed faint through the paper. She held it in both hands as she had held it in the chapel, by the edges.

She read it.

*Saturday 9 November 1974. Written Sunday night in the chapel, with Father Aurelio's lamp. At three in the morning I heard a boat in the channel with its engine cut. I went to Amadeu Pires's door and we lay in the reeds on the dry side. At four a lantern showed in the gate house. Duarte Mendes opened the door and worked the winch and lifted the gate. The tide was on the ebb. I stood up and said his name. He said the Mendes pans were the low ones, and that the surge would go through the third and second pans and the village would say it was the sea. He said, Go home, Benedita. I did not go home. The channel was in my pan by ten past seven. The sea did not come over the sill until twenty to nine. I have written the levels beneath. I have written them as I saw them.*

She lowered the page.

In the stillness she could hear, in the square, a dog.

"The man my grandmother names," said Ines, "is Duarte Mendes. He opened the Comporta Grande to save his pans. She wrote it down that night. Eleven people died of it, and my mother was the last name on the right."

She sat down.

---

Nobody shouted. What came was smaller. A woman on the second bench put her hand over her mouth. The chair turned a sheet of the proposal and turned it back.

Duarte kept his hands on the folder. His pale eyes were on the page in her lap, and he said nothing at all.

"Hours," said a voice from the window wall.

Amadeu Pires had come off the wall. He stood in the aisle with his cap crushed in his fist, one shoulder higher than the other. He had told her in her own kitchen, with the lamp between them, that he would not say it in the hall. She had not asked him to.

"The hours are right," he said. His voice was rough and louder than he meant it. "Three in the morning she came to my door. Four, the gate. I was on my face in the wet fifteen steps from him and I saw him lift it. The pin on the drum was mine. My lock. He cut it with a file and he had my key from the Thursday, for a survey, he said." He drew a breath through the broken nose. "I lay there. I did not shut it. I said afterwards the tide was making. It was not. I have said that twenty-five years to a net."

A sound went through the benches, low, like air let out of a bellows.

"And a thing I have not said to anyone." Amadeu put his hand in the pocket of his trousers. "Monday. The Monday after, I went to see to my gate house. I could not stay away from it. On the stone by the winch, on the floor against the block, was this."

He crossed to the table on the platform, and Duarte did not draw back, and he laid a thing on the folder with a small clink. A gold ring, thick, two bands in one.

"A man's," Amadeu said. "And a woman's, joined. It came off in the work of the file. He lost it in the water, he said. The water was nowhere near it. It was on my floor." He stepped back. "Look at his hands. He has scrubbed them since that night, raw and pale, and the band is the one mark that will not wash off. I kept the ring in a tin. It is his."

Duarte looked at the ring. His left hand moved on the folder, the thumb finding the pale band on his third finger, and stopped there. For a moment the whole hall watched a man's thumb.

"Twenty-five years," said Lurdes.

She had risen with a hand on the bench in front. She was small in the camphor coat and her voice shook only on the first word.

"I stand with Amadeu," she said. "I saw the lantern from my window. A small yellow one, at four. I heard the green boat with the cough in its engine, and the pole after. I told no one. I told myself it was the board." She looked at the Junta's table. "Benedita and I watched each other's lamps for twenty-five years. We never drew a curtain. I knew what she was waiting for. I did not have the courage she had."

Beside Ines, Clara drew a breath that she heard.

"It is not only Jaime who cut the chain," said Clara.

It was quiet and flat, and the hall heard every word of it. She had not raised her head from the back of the bench in front, and then she did, and looked at the table, at her father.

"Three weeks before they buried Benedita," she said, "Jaime Sousa went out of our kitchen door at night with a lantern. My father's coat was over his arm. He went down to the Comporta Grande and he cut the chain, and he searched the gate house with a light for what she kept. I saw him go. Jaime, you know it is so."

By the side door, where the foremen of the third pan stood together, a heavy young man in a clean cap held his cap at his chest. He had gone the colour of tallow. Men on either side of him did not look at him. He did not rise to deny it. He did not speak. After a time he looked at his boots.

---

"And the padre," said someone.

It was a man's voice from the middle of the hall, and others took it up in low murmurs. *Aurelio knew. He told him.* The words moved along the benches the way a draught moves along a row of candles.

Duarte spoke then, for the first time. He did not stand. He said, to the folder, "Father Aurelio told me of a page."

"He did not," said Lurdes.

She had not sat down. She had not been asked to speak and no one had told her to stop.

"I carried his dinner in his last year," she said. "He told no one anything, because he promised her. He kept his silence to the end. All he told Duarte Mendes was what he told us all. The roof, and the bread for the poor. Twice since Christmas Duarte asked what the box held, and twice he said that. If Duarte thought of a page he thought it himself. He guessed."

Duarte lifted his eyes then. They went to the ring on the folder, to the foreman who would not meet them, and along the benches, where no one did.

Ines stood again. The hall had gone from stillness to a pressure, like the air before a spring tide, and the next thing needed to be said by someone who would not leave.

"My grandmother's page says what she saw," she said. "The rest I know from the village. You were told it was the sea. There was a day when you could not have borne anything else. You buried your dead and the padre said the Lord's will. I took it too. I got on a bus. Every one of the eleven families agreed to call a man's choice weather, mine among them, and I will not ask the others to carry what I would not."

No one spoke.

"And who knew," said Ines. "Lurdes knew, and Amadeu, and the padre, and my grandmother. Jaime Sousa knows what he went to the gate house for. And the rest of you knew what a village knows. That the water came early. That a man's boots were wet. You did not ask because the answer was a neighbour." She looked along the benches. "I am asking now. Not to hang anyone. To have it said."

A woman on the second bench, the one who had put her hand to her mouth, said quietly, "We knew the water was early." And an old man by the wall said, "Yes." Then, one by one along the room, in the plain voices of people agreeing the price of fish, there were others. *Yes. We knew. Yes.* None of it was shouted. It was said as a ledger is read.

---

The Junta's chair cleared his throat and said that, in the circumstances, the proposal for the sluice stood in a different light and would not be put to the vote tonight. The chair looked at the table, at the folder, at the ring, and did not say the churchwarden's name. A man called from the wall that the vote be struck, and a dozen hands came up, quietly, and the chair counted them and wrote.

Rui moved from the back wall.

He came down the aisle with the long envelope in his hand, the cooperative's stamp on the flap. Everyone watched him. He stopped at the first bench, took the two sheets out, and laid one in Lurdes's hands. He gave the other to the old man by the wall. "Read it," he said. "Pass it down. Take it home. Anyone who wants another, I will bring it to the door."

Lurdes held the sheet close to her eyes. A woman reached over for it, and then another. A boy was sent to the cooperative for more, and ran.

"They will have it by morning in every house," said Rui, low, as he passed her bench. "He cannot take them all. Nor the page."

The page lay in Ines's lap with Clara's hand now an inch above it, not holding, only there. She folded it in four and put it in the tea towel and the towel in the bag, and the bag against her ribs. Nobody came near. Between the benches and the door a space had made itself, as if the room had decided.

Rui went back to his wall. He did not move from the door until the end.

"There is the matter of the note," Lurdes said from her bench. She was not asking. She was looking at Duarte across the whole length of the hall, with a sheet of copied paper in her lap. "Rui Matos signed a paper for the hospital in Faro when Graça was sick. It is in your safe. I have heard what that paper is for, and what it will do to his lease the day he is behind." She said it in the voice of a woman reading a bill. "I will stand surety for it. Put my name under his."

"And mine," said the old man by the wall.

"Mine," said the woman from the second bench. Then others, a thin line of voices, one household and the next. *Mine. Put mine.* Ines looked at Rui at the back, and Rui was looking at the floor, cap crushed in both hands.

"With these names under it the paper is secured," said the chair, writing. "Senhor Mendes has no ground to call it in. Does he call it in?"

Duarte did not answer. His hand did not go to the key of the safe. The note was not called in, and its hold on Rui's lease was gone.

He took his hand from the folder. He did not touch the ring. He stood, and the chair slid back, and the Junta shifted to let him by. He looked at no one. He walked down the aisle between the benches at a steady pace, past the foremen, past Jaime Sousa, who moved his boots to let him go by, past Rui at the door. He did not take his coat from the peg. The door opened and the evening came into the hall with a smell of the marsh and the sound of the dog, and the door closed on it.

The ring lay where Amadeu had set it, in the light of a window going gold.

Clara sat down slowly. She put her face in her hands and then took it out again. "He did not even say supper," she said.

---

On the night before Easter she lit the lamp.

Dusk came down on the marsh with a green sky and the channels holding the last of it like strips of tin. She stood at the kitchen window with the matches in her hand. The lamp stood on the sill, the brass foot and green bowl. She had filled it herself that afternoon. Her thumb had remembered the wick.

She struck the match and lit it, and turned the wick up to the height she had found it at the first night, and set the chimney. The flame stood. The window gave her back her own face and, behind it, the dark line of the bank.

*That it never be left empty.* That was what the notary had written down, and what she had taken for an old woman's habit of the oil.

She understood it now. It was not the oil. It was the light. Benedita had lit that lamp at dusk every day of her married life, and after the winter of 1974 it had meant something it had not meant before. In the window facing the marsh and the road and the gate, it had said to the village, and to the one other woman at the window three doors up, *I was there. I saw. I am awake.* And in the end it had said to whoever came after her, *Keep it lit for the night they opened the gate.*

Down the lane a light came on in a window with a flat cushion square to the glass. Lurdes had lit hers.

Ines stood a while. Then she went out and swept the step, because the step wanted it.

---

On Easter morning the bells rang from the parish church at Faro, carried thin over the marsh by the wind, and the chapel stood open at last with its notice gone from the door. She did not go. She sat in the passage under the dead clock with the heavy black receiver in her lap and dialled the notary at his home.

"Faria," said Dr. Figueira. She heard china behind him, a spoon in a cup. "Yesterday I waited until noon."

"I know. I am sorry. I was not coming."

"It is Easter. May I ask whether there is a difficulty."

"No difficulty." She looked at the clock, stopped at twenty to eight. "I am not selling the salina. Not to Sal do Sul. Not to anyone."

There was a pause she could hear him fill.

"Your grandmother did not ask for things she did not mean," he said at last.

"No."

"Then I will tell Senhor Nogueira. And Lisbon?"

"I will write to Lisbon," said Ines. "I will not be back on the fifteenth. Tell them I am keeping a pan."

She put the receiver back on its cradle, and the passage was quiet. The dead clock gave her nothing. She pulled on the boots by the door and went down the bank.

The sun was low and white over the beds. Rui was at the pan table with the tea flask, the plum-coloured clock and the new one ticking side by side on the shelf behind him, and he looked up when her boots came on the planks and said nothing. He held out the second rake. She took it.

The clay had dried over the week to a pale skin, and the salt was beginning to come, the first thin crust of the season, grey-white at the margins of the beds. She walked out into the strip beside his. She put her left hand in the pale hollow and her right below it, and drew the rake toward her. The head of it dragged a shining line through the crust, and the salt rose in a low ridge before the wooden blade, small crystals, white as flour, and she raked it into a row.

Beside her Rui drew his stroke. The two heads moved together down the bed, and behind them the ridge of the first salt lay in the sun.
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
      - t-lamp-wish
      - t-nogueira-books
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
      - t-who-opened-gate
      - t-benedita-evening
      - t-rake-hand
      - t-green-padlock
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
      - t-aurelio-warning
      - t-pires-flight
      - t-duarte-hands
      - t-clara-knows
      - t-plaque-keeper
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
      - t-winch-greased
      - t-chain-cut
      - t-rui-secret
      - t-clara-silence
      - t-ines-name
      - t-new-clock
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
      - t-duarte-keys
      - t-aurelio-kept
      - t-benedita-saw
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
    plants:
      - t-duarte-warned
      - t-box-removed
      - t-chapel-closed
      - t-marigolds-changed
    pays:
      - t-nogueira-books
    beats:
      - At Father Aurelio's funeral Mass the village fills the chapel and Duarte speaks the eulogy.
      - Senhor Nogueira telephones with a higher offer and a deadline; Ines tells him the signing is postponed again, and he lets slip that he asked about the pan's books because Duarte Mendes warned him they could spoil the sale.
      - "Rui tells Ines why he stays on the salina: Graça is buried in the village cemetery, and the pan is the one she carried water to every morning."
      - Ines walks to the chapel at dusk, finds it locked with a churchwarden's notice on the door that the chapel is closed until Easter, and decides to find who holds the key.
    task: CH-008
  - n: 9
    title: The keeper and the neighbour
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-key-under-salt
      - t-duarte-friday
      - t-gate-light-recent
      - t-pires-hall
    pays:
      - t-lurdes
      - t-amadeu
      - t-clara-key
      - t-lurdes-watch
      - t-lamp-oil
      - t-pires-flight
    beats:
      - Ines takes the tagged hasp to Amadeu Pires at the Comporta Grande and asks whose lock it was; that night he comes to her kitchen and tells her that he and Benedita were at the gate at four in the morning and saw Duarte Mendes open it; he admits he walked away from Ines at the Comporta Grande and said the tide was making when it was not because he had been at the gate and feared the village would learn it.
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
    plants:
      - t-duartes-man
      - t-broken-seal
      - t-page-reading
      - t-eleven-families
    pays:
      - t-stub
      - t-cut-hasp
      - t-aurelio-words
      - t-box-seal
      - t-sunday-margins
      - t-calendar-cross
      - t-nov10-entry
      - t-benedita-rule
      - t-who-opened-gate
      - t-benedita-evening
      - t-winch-greased
      - t-chain-cut
      - t-ines-name
      - t-aurelio-warning
      - t-duarte-keys
      - t-aurelio-kept
      - t-benedita-saw
      - t-box-removed
      - t-chapel-closed
      - t-key-under-salt
      - t-gate-light-recent
    beats:
      - At the kitchen table Ines sets the Sunday coin sums marked to the Luz in the ledger beside Father Aurelio's words and concludes that the place where people leave what they can spare is the chapel's donation box.
      - At night Ines unlocks the chapel with Clara's key and finds the pillar nail bare; the box is in the vestry press behind the altar, where Duarte had the sacristan carry it before the funeral and put his council seal of red wax on it, and the chapel is closed until Easter so that the box and the three keys (the priest's, the sacristan's, Clara's) stay in his hands; Ines breaks the seal.
      - Ines feels a stitched seam in the box's cloth lining and finds the torn ledger page sewn inside.
      - "She reads Benedita's entry for 9 November 1974: Duarte Mendes opened the Comporta Grande before the surge, saying it was to save his pans, and where Benedita herself was that evening and why she wrote only the Monday note afterwards."
      - She matches the page to the cut hasp and to her water record, and closes the box, keeping the page; the page also says that Benedita greased the winch and oiled the gate house lock every winter to keep proof that the gate could be worked, that Duarte's man cut the gate chain after her death to search for the page and hung the old lock back to hide it, and that Father Aurelio's warning not to dig meant the ground of the village's peace, which he kept by hiding the page; Ines writes Duarte's name under the ringed question Who has a key?.
      - From the page Ines learns what Benedita gave Father Aurelio at his back door and why he kept it dry in the box for twenty-five years, what Benedita saw at the gate that Aurelio says he should have let her keep, and that Duarte took every chapel key the morning the priest died to make sure the sealed box stayed shut.
      - Ines sees that the 21 February crossed on Benedita's kitchen calendar is the day Benedita meant to carry the page to the chapel box, and understands that the cross was Benedita's own.
      - Ines reads in Benedita's page why the ledger's entry for 10 November 1974 says only "Pan flooded" with no coins, and why Benedita let no one touch the ledger: it was the pan's memory and held the evidence against Duarte.
      - Ines asks Clara why she left the chapel key under the lump of salt, and Clara answers; the torn page and the cut chain show Ines that the light Lurdes saw in the gate house three weeks before the funeral was carried by Duarte's man when he cut the chain to search for the page.
    task: CH-010
  - n: 11
    title: The offer
    words:
      - 2600
      - 3400
    pov: ines
    plants:
      - t-duarte-ring
      - t-rui-note
      - t-jaime-sousa
      - t-aurelio-leak
      - t-copies
    pays:
      - t-duarte-offer
      - t-rui-lease
      - t-leonor
      - t-benedita-death
      - t-rui-ledger
      - t-rake-hand
      - t-green-padlock
      - t-rui-secret
      - t-clara-silence
      - t-new-clock
      - t-duarte-hands
      - t-clara-knows
      - t-plaque-keeper
      - t-duarte-warned
      - t-marigolds-changed
      - t-duarte-friday
      - t-duartes-man
      - t-broken-seal
    beats:
      - Rui tells Ines what he knew about the ledger and the gate house all along, why he stilled and shortened his stroke when she first asked, and that he kept silent because of his lease; he adds that Duarte fitted the new brass padlock to the green-door shed that winter to show him the lease could be closed on him, and that the pale hollow in the rake shaft was worn by Graça, who raked this pan beside Benedita until she died; he also says he took Benedita's stopped clock home to keep it safe and hung a new tin clock on its nail so no one would notice, and that he begged her to show the hasp to no one because he feared Duarte would learn Benedita's key was found.
      - Ines tells Rui she has found the page; that afternoon Duarte, who as churchwarden has found the council seal on the donation box broken, comes to the pan and offers three times the price of the pan, and the cancellation of Rui's lease debts, for the page. He lets slip that he warned Nogueira weeks before Benedita died because Father Aurelio had told him Benedita meant to put her page where he could not reach it.
      - Ines refuses, and Rui, whose lease is now at risk, copies the page at the cooperative office.
      - Clara goes to confront her father at his house, and comes back to tell Ines she will not stop her, and that she went silent at the pan because she had known since the hall that the ledger held something against her father; Ines sees that the pale ring band on Duarte's scrubbed, uncalloused hands is where he wore his ring until the flood, and that the hands never worked a pan.
      - Ines goes to the plaque at the chapel, says her mother's name aloud, and decides to read the page at the meeting.
      - Dona Lurdes tells Ines that she is the one who keeps the memorial plaque clean and sets marigolds beneath it, that she changed them early on the funeral morning before the rain and saw the sacristan carry the donation box out of the chapel under Duarte's orders, and what she saw in Benedita's face when she found her: that Benedita had died at peace, with the page already hidden and the lamp ready to be lit.
      - Ines gives Duarte her answer to his raised offer before his Friday deadline, and learns from Rui what lies behind the veiled warning about the lease.
      - Duarte names the broken council seal on the donation box at the pan, and Rui or Clara names the man of Duarte's who cut the gate chain and searched the gate house with a light.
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
      - t-lamp-wish
      - t-pires-hall
      - t-page-reading
      - t-eleven-families
      - t-duarte-ring
      - t-rui-note
      - t-jaime-sousa
      - t-aurelio-leak
      - t-copies
    beats:
      - At the village meeting on Saturday 3 April Ines reads the torn page aloud and names Duarte Mendes as the man who opened the gate to save his pans.
      - Amadeu and Dona Lurdes stand to confirm the hours; Duarte says nothing and leaves the hall.
      - That night, Easter Eve, Ines lights Benedita's lamp in the window and understands why Benedita asked the notary that it never be left empty: the window was to stay lit for the night the gate was opened.
      - On Easter morning Ines tells Dr. Figueira by telephone that she is not selling the salina and will not be back in Lisbon on the fifteenth, then rakes the first salt of the season beside Rui, the chapter ending on the raked salt.
      - Amadeu Pires, who swore he would not speak in the hall, stands and says in the hall what he saw at the gate.
      - Clara hears Benedita's page read in the hall with the others and stands beside Ines when it is read; from what the page and the village answer, Ines names which of the eleven families agreed to call a man's choice weather and who in the village knew.
      - Amadeu Pires says in the hall that on the Monday after the flood he found Duarte's ring in the gate house beside the winch, answering where Duarte's ring went and why his hands have been scrubbed ever since.
      - Duarte does not call in Rui's note: Dona Lurdes and the families who hear the page say they will stand surety for Rui's debt, so the note held in the office safe cannot be used against him or his lease.
      - Clara names Jaime Sousa in the hall as the man who cut the gate chain and searched the gate house with a light on her father's coat, and he does not rise to deny it.
      - Dona Lurdes or Amadeu says that Father Aurelio kept his silence to the end and told Duarte only the roof and the bread for the poor, so Duarte's claim that Aurelio told him of the page was his own guess.
      - Rui hands the cooperative copies of the page to the families after Ines reads, so that the page itself and its copies are safe from Duarte and no one can take them before the meeting ends.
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
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-03.md' <<'SIR_BOOK_EOF'
# Chapter 3 — Mendes
POV: Ines · When: Thursday, the day after chapter 2 (late March; Saturday 3 April is the day before Easter) · Where: Faro (notary's office), Mendes warehouse, Duarte's house in Alvor, Café Sol, the road to Benedita's house
## What happens
- Ines takes the bus to Faro, carrying the sealed notary's envelope and the ledger. Dr. Figueira shows her the deed of gift (the Faria salina: four beds, reservoir, bank, hut, gatepost; Ines sole heir). He adds that Benedita asked that the lamp not be left empty; it has no legal force.
- Nogueira (Sal do Sul, green tie with salt-pyramid pin) offers a sum a third above what she expected, payable on signature, valid to the end of March. She asks if he wants the pan's books; he says no, then "Unless there is something in them you think I should see." She says no. She takes the copy of the offer; on the stair landing she checks the ledger's stub.
- Duarte Mendes, at his warehouse, says Sal do Sul wants three pans in a row and the Faria pan (the fourth) gives the way to the sluice. He offers a quarter more than Nogueira, valid to the end of the month, citing a project needing cash and a coming meeting. He urges signing within ten days; says "bus" twice. His pan is the third. She says only "I will think about it."
- Clara, Duarte's daughter, welcomes her at his house with cake. She shows an iron chapel key with green ribbon, says the door is hers on Saturdays, and offers Ines entry any time. She notes Ines passed the slab without turning her head. She says Duarte wants the Comporta Grande sluice rebuilt, and urges Ines to attend the meeting.
- At Café Sol, Ines reads the notice: village meeting Saturday 3 April, 6 pm, village hall, vote on Duarte's proposal to rebuild the old sluice with regional board funds; Padre Aurelio to bless.
- She writes the day's statements in her notebook, with "Duarte: Comporta" underlined, and decides to walk the sea wall to the gate tomorrow.
## State at the end
- Ines: walking to Benedita's house; has the ledger, the offer copy, the notebook; has not signed, has not told either buyer about the stub or key.
- Clara keeps the chapel key in her cardigan pocket.
## Threads
- planted: t-duarte-offer, t-meeting, t-clara-key, t-lamp-wish, t-nogueira-books · advanced: t-sale, t-lamp · paid: none
## Last lines
> She turned and went down toward the house. She would fill the lamp before dark. And tomorrow, she decided, she would walk out along the sea wall in daylight, to the gate, and look at it with her own eyes, as she would have looked at any structure she was asked to give an opinion on.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-04.md' <<'SIR_BOOK_EOF'
# Chapter 4 — The water record
POV: Ines Faria · When: the day before the planned signing, sunrise to evening · Where: the salt pan, Rui's hut, the grandmother's kitchen and passage

## What happens
- Ines, in her grandmother's too-large boots, meets Rui at the pan. She says the sale is not signed and the pan is still hers to look after. Rui gives her the flat-headed rake and teaches her to level the clay floor of a bed ("not the flower yet, that is May").
- Her palms redden where the shaft sits; Rui says they will blister, then harden.
- Over tea she asks about the sheds. Rui says the big shed at the end of the row and the small one with the green door behind his hut are both Duarte's. He stores salt in the small one in wet months and pays by the year, a little plus a sack at Christmas; Duarte never raised it in nine years. There is no other place. Rui calls Duarte "a fair man". Ines notes the green door's padlock is new brass.
- Back in the kitchen she copies the ledger into her notebook from 4 October. She finds the channel lag behind the sea is about 1h10 with the gate open, and that with the gate shut the channel does not rise above 8 dm.
- She reads the Monday 11 November entry: "Hut: water to the shelf. Clock stopped 7.10. Mud line on the post 19 dm over the notch. Board gone." She works out that the channel stood at the shelf at 7.10 pm on 9 November, before the sea came over the gate (8.40 pm, per the report). A surge cannot explain it, so the gate must have been open.
- She phones Dr. Figueira in Faro and postpones the signing a week to 3 April, 10 am. He says Nogueira's offer is held to the end of the month and she may lose the price. He tells her he will say an inventory is incomplete.
- She writes in the notebook: "Someone opened the gate." She sets the lamp on the table and begins to trim the wick.

## State at the end
- Ines: at the house; believes the gate was opened deliberately; has blistering palms and a burned palm from the kettle handle; carries the notebook and ledger.
- Rui: at the pan; has not been told her finding.
- Figueira: knows only that the signing moved to 3 April.

## Threads
- planted: Duarte's new padlock on the green-door shed; Rui's dependence on Duarte's sheds · advanced: the 9 November night (clock stopped 7.10; gate open); the sale deadline · paid: none

## Last lines
> Then she got up, and took the lamp from the sill, and set it on the table, and began to trim the wick.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-05.md' <<'SIR_BOOK_EOF'
# Chapter 5 — What the priest says
POV: Ines Faria · When: the day after the lamp burned all night (morning to night) · Where: parish house, chapel wall, Comporta Grande gate, Mendes house, Benedita's kitchen

## What happens
- Ines leaves the rake and goes to the parish house with the notebook and ledger in her bag. Frail Father Aurelio says only that the flood was the Lord's will, "not to be read like a ledger" (he says the word unknowing). He counted eleven brought in on doors and wrote their names in the book of the dead. He tells her "Don't dig, child."
- At the plaque on the chapel's outer wall (dated 9 November 1974, "The sea took them") she reads ten names, then refuses to look at the eleventh, Leonor Faria, her mother, last on the right column. She says aloud "I have not got to it. Not yet."
- On the bank path at the Comporta Grande she meets old Pires, who kept the gate forty years, mending a trammel net. She asks who had the gate on 9 November. He stands, says "Tide's making" (it is not; an hour of ebb remains) and walks off, leaving the net and needle.
- She does not approach the gate house door (key in her bag, in a tea towel) and does not touch the net.
- Supper at the Mendes house with Duarte and Clara (invitation on a seed packet). Duarte toasts "the eleven". Ines sees his hands: no calluses, a pale ring band on the left third finger; his thumb runs along the glass stem at "keep faith". She compares it to the hollow of a grip in the shaft and cannot say whether it fits.
- Ines walks home; Lurdes's window chair is occupied. She lights the lamp and sets it on the sill facing out.

## State at the end
- Ines: at her grandmother's kitchen, blistered hands, carries ledger, notebook, gate house key. Knows Pires reacted to 1974; has no answer on Duarte.
- Duarte, Clara: at home; Clara's look at Ines lingers.
- Pires: gone toward the village. Aurelio: at the parish house.

## Threads
- planted: Pires's flight; Duarte's thumb and missing ring · advanced: the eleven, the gate, the key, the plaque · paid: none

## Last lines
> Then she carried it to the window and set it on the sill, facing out, where it could be seen from the road, and from the marsh, and from the chair.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-06.md' <<'SIR_BOOK_EOF'
# Chapter 6 — The gate house
POV: Ines · When: one day, first light to afternoon (she has carried the key two days) · Where: the pan, the channel bank path, the gate and gate house, the pan bank

## What happens
- Rui meets Ines at the pan at first light. She asks to open the gate house; Rui says he was told it was empty and that Pires's key was never asked back. He comes along.
- At the gate, the net and crate are gone from the post. A flattened line runs through the weeds to the door.
- Her key opens the rusted padlock easily; the shackle is freshly greased with machine oil. Inside: dry room, bench, rope, and a greased winch whose chain runs toward the gate.
- Rui finds a closed old lock on the chain with the chain cut beside it. The cut is new (weeks old), the lock old. He reasons someone hid the cut.
- On a nail by the door hangs a cut hasp half with a tag in her grandmother's hand: "Nov 74." Rui reads the burr as cut from inside, by someone with a key.
- Rui asks her not to show it to anyone in the village (naming Lurdes, the shop girl, Clara, the priest, Café Sol men). She agrees "for a time", not to the rest. She pockets it in the tea towel and leaves the padlock open a hair.
- Afternoon at the pan, Clara tells her to leave the past alone. Ines lays out the timing (water up the channel at 7:10, sea over the sill at 8:40), says the gate was opened on purpose by a man with a key, and that Clara's father drank to the eleven with a steady hand. Clara says nothing and walks away.
- Ines writes notes ending "Who has a key?", circles it, and writes a name she does not say.

## State at the end
- Ines: at the pan; carries the ledger, key, and hasp in the bag; has told Clara her theory; has an unspoken name.
- Rui: gone to the sheds; knows what she found; asked her to keep it quiet.
- Clara: left silently, not having said what she came to say.

## Threads
- planted: greased winch and padlock; new cut in the chain; hasp tagged "Nov 74"; line of trodden weeds; missing net and crate
- advanced: gate-opened-on-purpose theory; key question; Rui's secrecy request
- paid: gate house opened

## Last lines
> She looked at the last line, and drew a ring around it, and under it, smaller, wrote a name she did not say.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-07.md' <<'SIR_BOOK_EOF'
# Chapter 7 — Father Aurelio
POV: Ines · When: after midnight to dawn, the night after her daytime visit to the priest · Where: Ines's house, the village streets, the parish house back room, the chapel square
## What happens
- After midnight the deaf sacristan knocks and says the Padre, his cousin, has asked for Benedita's granddaughter since evening. Ines takes the bag (hasp, key, black book) and goes with him.
- In the back room the dressed, frail priest sends the sacristan and housekeeper out, apologises for his "soft ground" talk, and takes her hand.
- He says Benedita once came to him at night and gave him "what she could not keep". He will not say what. He kept it, neither using nor destroying it, "where people leave what they can spare".
- He says the council opens that place only at Easter, counts and records it, and the money goes to the roof and bread for the poor. He arranged this so that another person would be the one to open it.
- He will not answer whether it is a page from the ledger. He says he should have given it back to Benedita, "you were the one who saw". He tells Ines not to let them say it was the Lord, who "was not at the gate", and to tell Benedita he "kept it dry".
- He dies in his chair holding her hand. The housekeeper checks his neck. The sacristan lights a candle before the crucifix.
- At dawn Ines stands before the chapel, thinking of a small wooden box with a slot. Duarte Mendes arrives with a folded paper, a large key ring and a boy with a ladder. He says the council has agreed that he will keep the chapel keys until a new priest is named. She says nothing. He unlocks the door and goes in with the boy.
## State at the end
- Ines: walking home with the bag (hasp, key, book); knows the item is kept where people leave what they can spare and is opened only at Easter. She does not yet say what it is or where.
- Duarte: inside the chapel with the keys and the boy. He saw her bag and the parish house, and took her silence as agreement.
- Aurelio: dead, a candle lit. Sacristan and housekeeper remain at the parish house.
## Threads
- planted: t-aurelio-words, t-box-seal · advanced: the hasp and bag · paid: none
## Last lines
> Then she walked home across the stones, past the lemon tree and the shuttered house, to light the lamp in the window, though it was day.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-08.md' <<'SIR_BOOK_EOF'
# Chapter 8 — The funeral
POV: Ines · When: the third morning after Father Aurelio's death, through to dusk · Where: the village square, the chapel and its cemetery, Ines's house, the chapel door
## What happens
- Ines walks Lurdes to the funeral in rain. Inside the chapel she sees there is no box: only a nail in the pillar by the door and a paler square on the plaster below it.
- Clara keeps her a place on the third bench. Rui is one of six bearers. A young priest from Faro with a cold says the Mass.
- Duarte Mendes eulogises Aurelio: the roof, the sick, the worst night when the priest "kept the door". "We are a village that keeps the door." Clara's hand whitens on her coat. Ines thinks he is good at this and that every word was true and chosen.
- Aurelio is buried by the south wall under the bay tree. Ines sees a plain slab with an empty clay pot nearest the gate and looks away. She leaves before the food.
- Nogueira telephones. He has a higher figure (a tenth above the last), and the board meets on 1 April, so he holds only to the thirty-first. Ines postpones the signing again. He says Duarte Mendes warned him weeks before Benedita died that old salinas' old papers can spoil a sale. She tells him the books are "tide tables and salt weights".
- Rui comes at four. Ines lights the lamp. She asks about the slab: it is Graça, buried nearest the pan. For six years she carried fresh water to Benedita's pan every morning. Rui says Duarte would let him work the pan for a year or two, then want his own man.
- At dusk Ines finds the chapel door locked with a typed notice fixed by four brass tacks. It is signed D. Mendes and closes the chapel until Easter Sunday "for the safekeeping of its contents". She resolves to ask the sacristan in the morning who holds which key.
## State at the end
- Ines: at the chapel door, then walking home; carries the bag. Knows the box was taken from its nail, the chapel is closed, and Duarte spoke to Nogueira about old papers before Benedita died.
- Rui: gone down to the pan for the evening tide. He has told Ines why he stays.
- Duarte: has locked the chapel and posted the notice.
- Lurdes and Clara: at the funeral.
## Threads
- planted: the closure notice, Duarte's warning to Nogueira · advanced: t-box-seal, Nogueira's deadline, Rui and Graça · paid: none
## Last lines
> In the window of the yellow house a bead of flame was still burning, where she had left it, and she walked toward it.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-09.md' <<'SIR_BOOK_EOF'
# Chapter 9 — The keeper and the neighbour
POV: Ines Faria · When: the days after the funeral (one day and night, then the next day to dusk) · Where: the church (sacristan), the landing stage, Benedita's kitchen, Lurdes's kitchen, the salt pan

## What happens
- The sacristan says the Churchwarden has all the keys and a paper. Ines goes to the gate and shows Amadeu Pires the hasp (tag "Nov 74"). He tells her to come no further and says he will come to her kitchen after dark.
- At nine Amadeu comes. The hasp was his lock, on the winch-drum pin; one key. Duarte Mendes borrowed his door key on the Thursday, saying the board would survey the gate.
- Amadeu says that at 4 a.m. Saturday (9 Nov 1974) he and Benedita lay in the reeds and saw Duarte open the gate on the ebb. Benedita confronted him; Duarte said the Mendes pans were the low ones and the village would blame the sea. Amadeu stayed hidden. He lied at the Comporta Grande (said the tide was making) from fear. He will not say it in the hall.
- Ines writes "4 a.m., Saturday" under "Who has a key?". Next morning Lurdes says she saw the lantern at the gate house at 4 a.m. and heard Duarte's green boat. She saw a light there three weeks ago. She admits she filled Benedita's lamp and struck the three matches.
- Duarte visits at three with lemons. He offers a fifth above Nogueira's figure, paid on signing at Dr. Figueira's, and mentions Rui Matos's lease. He wants an answer by Friday; the thirty-first is Wednesday week.
- At dusk Clara tells Ines her father came home at dawn that Saturday with boots wet to the knee. She refuses to give the chapel key.
- After Clara leaves, Ines finds a black key with a faded green ribbon under a lump of salt on the pan table and takes it toward the chapel.

## State at the end
- Ines: carries the ledger, hasp, two keys (the ribbon key and the other key) in the bag; heading to the chapel. Knows Duarte opened the gate.
- Amadeu: has told only Ines, in her kitchen. Lurdes: at home; will not be named further.
- Clara: refused the key; her statement concerns the boots.
- Duarte: awaiting an answer by Friday.

## Threads
- planted: Duarte's offer and veiled mention of Rui's lease; the key under the salt
- advanced: who opened the gate; the hasp; the lamp
- paid: who filled the lamp (Lurdes)

## Last lines
> Then she put it in the bag with the ledger, and the hasp, and the other key, and shouldered the strap, and turned toward the chapel.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-10.md' <<'SIR_BOOK_EOF'
# Chapter 10 — The donation box
POV: Ines Faria · When: the night after Clara's visit at dusk (dusk, then eleven at night) · Where: Benedita's kitchen, the cemetery wall, the chapel (nave, vestry), the lane

## What happens
- At the kitchen table Ines reads the ledger's Sunday margins: a small sum marked D every Sunday for twenty-four years, none on 10 November. She takes Father Aurelio's "where people leave what they can spare" to mean the donation box, whose pillar nail and pale plaster square are bare.
- At eleven she unlocks the chapel with the ribbon key and finds the vestry press sealed with cord and red wax (tower and three waves), with a card: "Sealed by the Council. D. Mendes, Churchwarden", dated the morning Father Aurelio died. She breaks the seal.
- In the box (iron-bound, wire through the hasp) she finds a folded page sewn under the green lining, opened with the hasp's burr. It fits the ledger stub.
- Benedita's page (Sat 9 Nov 1974): Duarte lifted the Comporta Grande at four on the ebb "to save his pans"; she did not have the pin or key; he later threatened her to stay silent; she tore the page out and gave it to Aurelio. Its back lists "Winch greased. Lock oiled" yearly from 1976, ending with "The gate can be worked."
- A pinned half-sheet from Aurelio says the gate chain was cut after Benedita died, that Duarte asked about the box, and that "Do not dig" meant the peace of the village. A slip from Benedita: on Sunday 21 February she would take the page from the box to the hall. Ines realises the calendar cross was a promise.
- Ines keeps the page, re-closes the box and cord (seal left broken), and writes DUARTE MENDES in her notebook.
- Clara, sitting on the front bench, admits she left the key under the salt on purpose. She asks not to hear the page read, says Duarte had the sacristan carry the box away, and locks the door behind Ines.

## State at the end
- Ines: walking home with the page, ledger, hasp and other key in the bag; knows Duarte opened the gate and that the page is evidence.
- Clara: in the chapel, locked in; knows it is Duarte's name.
- Box: back in the press, seal broken.

## Threads
- planted: none new
- advanced: Duarte's guilt; the cut chain (Duarte's man looking for the page)
- paid: the donation box; the calendar cross; "Do not dig"; the missing page; the key under the salt

## Last lines
> She walked home toward them with the page against her ribs, and did not take the back way.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-11.md' <<'SIR_BOOK_EOF'
# Chapter 11 — The offer
POV: Ines Faria · When: Thursday grey morning, three in the afternoon, dusk, nine at night; then the next morning (Friday) at first light and before ten · Where: the pan (beds, hut, pan table), Benedita's kitchen, the chapel wall, Duarte's warehouse office

## What happens
- Ines asks Rui what he knew. He says he never saw inside the book, knew of the key and grease tin, and stilled because he feared losing roof, shed and debt. Duarte had the shed padlock changed after Rui walked Benedita to the gate in December. The pale hollow in the rake is Graça's. The tin clock is new; he took the plum-coloured one, stopped at ten past seven, home. Ines tells him she found the page naming Duarte.
- At three Duarte comes with Jaime. He says the council seal was found broken and the coin untouched. He offers three times the price plus cancelling Rui's debts, for the pan "and for the page", and lets slip that Aurelio told him of it and that he spoke to the buyer's man Nogueira weeks before Benedita died. Ines refuses. The offer stands until Friday.
- Rui takes the page to the cooperative office to copy twice.
- At dusk Clara says she told Duarte (he washed his hands, said "Your supper is on the stove"), will not stand in Ines's way, had known since the hall, and names Jaime Sousa as the man with the lantern who cut the chain. Duarte lost his ring the Monday after the flood. Rui returns at nine with the copies and the page.
- At first light Ines says her mother's name at the memorial stone and promises to read the page aloud. Lurdes says she leaves the marigolds, saw the sacristan carry the box into the vestry under Duarte's orders, and found Benedita's face at peace.
- Before ten Ines refuses Duarte at the warehouse, shows one copy, and says she will read the page at the meeting on the third. He hints at the shed lease.
- Rui explains Duarte's note for Graça's hospital costs. Ines fits her palm into the rake's hollow and rakes.

## State at the end
- Ines: has the page and copies; will read it at the meeting on the third; refused all offers.
- Rui: keeps the lease risk; both clocks on the shelf.
- Clara: will not intervene. Duarte: has refused answer in hand.

## Threads
- planted: Duarte's note held in the office safe; Nogueira; the lease threat
- advanced: Duarte's guilt; Jaime Sousa and the chain; the page's copies
- paid: Rui's stilling; the pale hollow; the tin clock; the padlock; the ring

## Last lines
> She walked out into the bed and drew the head toward her through the clay.
SIR_BOOK_EOF
mkdir -p 'books/the-salt-ledger/summaries'
cat > 'books/the-salt-ledger/summaries/ch-12.md' <<'SIR_BOOK_EOF'
# Chapter 12 — The meeting
POV: Ines · When: Saturday 3 April (evening meeting), the night before Easter, and Easter morning · Where: the salina pan, the village hall behind the square, Ines's kitchen window and passage, the pan table

## What happens
- Ines works the pan through ten o'clock, the hour of the Faro signing, then goes to the village hall at half past five with the page in a tea towel in her bag. She sits by Clara on the third bench from the back; Rui stands at the back wall, Lurdes sits ahead, Amadeu Pires stands at the far wall.
- The Junta reads Duarte's proposal to rebuild the Comporta Grande in concrete. Ines stands, says she is Benedita's granddaughter, reads the 1974 page naming Duarte Mendes as opening the gate, and says eleven died.
- Amadeu confirms the hours, admits he lay in the reeds and did not stop it, and lays on Duarte's folder a gold double ring found on the gate house floor the Monday after. Duarte's thumb finds the pale band on his finger.
- Lurdes says she saw the lantern and heard the green boat, and says Father Aurelio told Duarte nothing. Clara says Jaime Sousa cut the chain at night with her father's coat on his arm; Jaime does not deny it.
- Ines asks the village to say what it knew. Several answer "Yes. We knew."
- The chair strikes the sluice vote. Rui hands out copies of the cooperative sheets. Lurdes and others offer to stand surety for Rui's hospital note; the chair rules Duarte has no ground to call it in. Duarte, without answering, leaves without his coat.
- On the night before Easter Ines lights the lamp; Lurdes lights hers.
- On Easter morning Ines phones Dr. Figueira: she is not selling the salina and will not be in Lisbon on the fifteenth. She takes the second rake from Rui and they rake the first salt.

## State at the end
- Ines: at the pan, keeping the salina; carries the page in the bag. Rui: at the pan with her; note's hold gone. Duarte: left the hall, ring left on the folder. Amadeu, Lurdes, Clara: have spoken publicly. Jaime: silent, exposed.

## Threads
- planted: none
- advanced: the page, the ring, the chain-cutting, Rui's note, the lamp
- paid: the page read publicly; Rui's note secured; sale refused

## Last lines
> Beside her Rui drew his stroke. The two heads moved together down the bed, and behind them the ridge of the first salt lay in the sun.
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
cat > 'work/tasks/CH-003.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-003",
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
          "evidence": "Nogueira offers the figure",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 25,
          "quote": "Sal do Sul is a serious buyer.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Duarte presses to sign this month",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 99,
          "quote": "Sign this month. A week from now, ten days.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "FAIL",
          "method": "verifier+refuter",
          "refuter": "refuted",
          "evidence": "Page never states the house is Duarte's/her father's; Clara says 'Papá telephoned' implying separate residence",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 121
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Notice on door, Ines copies date",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 193,
          "quote": "VILLAGE MEETING. Saturday 3 April, at six in the evening, in the village hall.",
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
          "evidence": "Nogueira offers the figure",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 25,
          "quote": "Sal do Sul is a serious buyer.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Duarte presses to sign this month",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 99,
          "quote": "Sign this month. A week from now, ten days.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Clara: Welcome to my father's house; key shown",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 157,
          "quote": "\"This is the chapel,\" she said. \"The padre has one and I have one, and the sacristan has a third he cannot hear the lock with.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Notice on door, Ines copies date",
          "file": "books/the-salt-ledger/manuscript/ch-03.md",
          "line": 193,
          "quote": "VILLAGE MEETING. Saturday 3 April, at six in the evening, in the village hall.",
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
- [x] On the page: Ines meets Dr. Figueira the notary in Faro and Senhor Nogueira of Sal do Sul, who offers a price for the pan.
- [x] On the page: Back in Alvor, Duarte Mendes receives Ines at his warehouse, offers to buy the pan himself at a higher price, and presses her to sign this month.
- [x] On the page: Clara Mendes welcomes Ines at her father's house and shows the key to the chapel she keeps as sacristan's helper.
- [x] On the page: A notice on the café door announces the village meeting on Saturday 3 April on Duarte's plan to rebuild the old sluice; Ines reads it and copies the date into her notebook.
- [x] Chapter 3 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 3 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-002
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-004.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-004",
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
          "evidence": "Rui says the shed is Duarte's and he pays by the year; Duarte Mendes established in ch 3.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 45,
          "quote": "\"Also Duarte's.\" Rui drank. \"I keep the salt there, in the wet months. After the harvest. Benedita kept hers there too, when she needed. I pay him by the year.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Kitchen table reconstruction from five weeks of levels.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 75,
          "quote": "She worked slowly. After an hour she had five weeks copied. She laid her ruler across the page and ran her finger down the supply channel column and began to see the habits of the place.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Channel rose before sea; surge impossible.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 129,
          "quote": "The channel had risen before the sea. It had risen by something like two and a half hours before the sea's own peak, and by an hour and a half before the sea could have reached the gate at all. A storm surge from the sea could not do that.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Phone call postpones a week; notebook line 'Someone opened the gate.'",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 151,
          "quote": "\"Doctor, I would like to put the signing off. By a week.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Thread resolved in notebook conclusion.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 185,
          "quote": "*Channel up by 7.10 pm, 9 Nov 74. Sea not over the gate till 8.40. Gate shut: channel cannot rise. Therefore the gate was open.*",
          "quote_check": "passed"
        },
        {
          "index": 6,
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
          "evidence": "Rui says the shed is Duarte's and he pays by the year; Duarte Mendes established in ch 3.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 45,
          "quote": "\"Also Duarte's.\" Rui drank. \"I keep the salt there, in the wet months. After the harvest. Benedita kept hers there too, when she needed. I pay him by the year.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Kitchen table reconstruction from five weeks of levels.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 75,
          "quote": "She worked slowly. After an hour she had five weeks copied. She laid her ruler across the page and ran her finger down the supply channel column and began to see the habits of the place.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Channel rose before sea; surge impossible.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 129,
          "quote": "The channel had risen before the sea. It had risen by something like two and a half hours before the sea's own peak, and by an hour and a half before the sea could have reached the gate at all. A storm surge from the sea could not do that.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Re-verified after date repair: phone call postpones a week to the third of April; notebook line on page.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 189,
          "quote": "*Someone opened the gate.*",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Thread resolved in notebook conclusion.",
          "file": "books/the-salt-ledger/manuscript/ch-04.md",
          "line": 185,
          "quote": "*Channel up by 7.10 pm, 9 Nov 74. Sea not over the gate till 8.40. Gate shut: channel cannot rise. Therefore the gate was open.*",
          "quote_check": "passed"
        },
        {
          "index": 6,
          "verdict": "PASS",
          "method": "enumerate",
          "refuter": null,
          "evidence": "exit 0 after repair"
        }
      ]
    }
  ]
}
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
- [x] On the page: Ines works the pan beside Rui through a morning, learning the rake, and Rui tells her he rents his storage from Duarte Mendes.
- [x] On the page: At the kitchen table Ines reconstructs the November 1974 water record from the ledger's levels in the weeks around the gap.
- [x] On the page: Her calculation shows the inner channel rose hours before the sea tide peaked, which a storm surge from the sea cannot do.
- [x] On the page: Ines telephones Dr. Figueira and postpones the signing by one week, and writes in her notebook that someone opened the gate.
- [x] On the page: thread "t-water-record" (The ledger's sluice levels do not fit a storm surge) is resolved
- [x] Chapter 4 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 4 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-003
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-005.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-005",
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
          "evidence": "Aurelio frail, says flood was Lord's will",
          "file": "books/the-salt-ledger/manuscript/ch-05.md",
          "line": 43,
          "quote": "It was a terrible thing, Ines. But it was the Lord's will. It was His will, and we are not meant to read it like a ledger.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "After repair 1: eleventh name identified as Leonor Faria, count corrected",
          "file": "books/the-salt-ledger/manuscript/ch-05.md",
          "line": 81,
          "quote": "She did not look at it. It was Leonor Faria, her mother, and she did not look.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Pires mends net, walks away at 1974",
          "file": "books/the-salt-ledger/manuscript/ch-05.md",
          "line": 123,
          "quote": "\"Senhor Pires,\" she said. \"I want to ask about 1974.\"",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Toast and hands",
          "file": "books/the-salt-ledger/manuscript/ch-05.md",
          "line": 175,
          "quote": "Ines raised her glass. She did not say anything. She was watching his hands.",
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
- [x] On the page: Ines visits Father Aurelio at the parish house; he is frail and tells her the flood was God's will.
- [x] On the page: At the chapel she reads ten of the eleven names on the memorial plaque and stops before Leonor Faria's, which she does not look at.
- [x] On the page: Ines finds Amadeu Pires mending a net by the Comporta Grande; he was the gate keeper, and he walks away when she asks about 1974.
- [x] On the page: At supper at the Mendes house Duarte toasts the memory of the dead, and Ines watches his hands.
- [x] Chapter 5 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 5 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-004
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-006.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-006",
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
          "evidence": "Key opens gate house; winch greased; chain at the old lock cut.",
          "file": "books/the-salt-ledger/manuscript/ch-06.md",
          "line": 83,
          "quote": "The chain had been cut.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Nail inside, cut hasp with tag Nov 74 in grandmother's hand.",
          "file": "books/the-salt-ledger/manuscript/ch-06.md",
          "line": 109,
          "quote": "were two words and a number. *Nov 74.*",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Rui: cut from inside, someone had a key; asks her not to show it.",
          "file": "books/the-salt-ledger/manuscript/ch-06.md",
          "line": 133,
          "quote": "This was cut from the inside. By someone standing where we are standing.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Clara warns, Ines states suspicion, Clara leaves silent.",
          "file": "books/the-salt-ledger/manuscript/ch-06.md",
          "line": 219,
          "quote": "She did not look back. She did not say one word.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "The tin key opens the gate house lock.",
          "file": "books/the-salt-ledger/manuscript/ch-06.md",
          "line": 47,
          "quote": "It turned with a dry small clack, and the shackle jumped up out of the body of the lock, and hung.",
          "quote_check": "passed"
        },
        {
          "index": 6,
          "verdict": "PASS",
          "method": "enumerate",
          "refuter": null,
          "evidence": "enumerate gate exit 0"
        }
      ]
    }
  ]
}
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
- [x] On the page: Ines and Rui open the gate house with Benedita's key and find the winch greased and the gate's old chain lock cut.
- [x] On the page: On a nail inside hangs a cut padlock hasp with a paper tag reading Nov 74 in Benedita's hand.
- [x] On the page: Rui says the lock was cut from inside the gate house by someone with a key, and he asks her not to show the hasp to anyone in the village.
- [x] On the page: Clara finds Ines at the pan, warns her to leave the past alone, and Ines tells her what she suspects; Clara leaves without a word.
- [x] On the page: thread "t-gate-key" (The gate house key in Benedita's tin) is resolved
- [x] Chapter 6 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 6 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-005
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-007.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-007",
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
          "evidence": "Sacristan says Aurelio asks for Benedita's granddaughter",
          "file": "books/the-salt-ledger/manuscript/ch-07.md",
          "line": 15,
          "quote": "He asks for Benedita's granddaughter. He has asked since the evening.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Aurelio says all three elements in dialogue",
          "file": "books/the-salt-ledger/manuscript/ch-07.md",
          "line": 69,
          "quote": "The council opens that place. Only at Easter. Once a year.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Death in chair holding hand; sacristan lights candle",
          "file": "books/the-salt-ledger/manuscript/ch-07.md",
          "line": 127,
          "quote": "He lit the candle, and held the match until it burned his finger, and shook it out, and set the candle in the saucer in front of the cross.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Duarte arrives for keys, Ines silent",
          "file": "books/the-salt-ledger/manuscript/ch-07.md",
          "line": 175,
          "quote": "She looked at Duarte Mendes, and held the bag with both hands, and said nothing.",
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
- [x] On the page: The sacristan sends for Ines at night because Father Aurelio asks for Benedita's granddaughter.
- [x] On the page: Aurelio tells Ines that her grandmother gave him what she could not keep, that he kept it where people leave what they can spare, and that the council opens that place only at Easter.
- [x] On the page: Father Aurelio dies in his chair at the parish house while Ines holds his hand; the sacristan lights a candle.
- [x] On the page: At dawn Ines sees Duarte Mendes arrive as churchwarden to take charge of the chapel keys, and she says nothing.
- [x] Chapter 7 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 7 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-006
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-008.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-008",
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
          "evidence": "Chapel full; Duarte goes to the front and delivers the eulogy.",
          "file": "books/the-salt-ledger/manuscript/ch-08.md",
          "line": 23,
          "quote": "Near the end Duarte Mendes went to the front.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Higher offer, deadline, postponed again, Duarte's warning slips out.",
          "file": "books/the-salt-ledger/manuscript/ch-08.md",
          "line": 67,
          "quote": "\"I confess I asked because Senhor Mendes had mentioned them to me. Duarte Mendes.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Rui explains Graça's grave and the water she carried to the pan.",
          "file": "books/the-salt-ledger/manuscript/ch-08.md",
          "line": 121,
          "quote": "\"No. You have not asked why I stay.\" He said it without reproach.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Dusk, locked door, notice until Easter, decides to ask who holds key.",
          "file": "books/the-salt-ledger/manuscript/ch-08.md",
          "line": 177,
          "quote": "She would go to the parish house in the morning.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Thread resolved: Nogueira suspected nothing.",
          "file": "books/the-salt-ledger/manuscript/ch-08.md",
          "line": 83,
          "quote": "So there was that. Nogueira suspected nothing.",
          "quote_check": "passed"
        },
        {
          "index": 6,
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
Threads planted: none · threads paid: t-nogueira-books.

## Plan
1. At Father Aurelio's funeral Mass the village fills the chapel and Duarte speaks the eulogy.
2. Senhor Nogueira telephones with a higher offer and a deadline; Ines tells him the signing is postponed again, and he lets slip that he asked about the pan's books because Duarte Mendes warned him they could spoil the sale.
3. Rui tells Ines why he stays on the salina: Graça is buried in the village cemetery, and the pan is the one she carried water to every morning.
4. Ines walks to the chapel at dusk, finds it locked with a churchwarden's notice on the door that the chapel is closed until Easter, and decides to find who holds the key.

## Acceptance Criteria
- [x] On the page: At Father Aurelio's funeral Mass the village fills the chapel and Duarte speaks the eulogy.
- [x] On the page: Senhor Nogueira telephones with a higher offer and a deadline; Ines tells him the signing is postponed again, and he lets slip that he asked about the pan's books because Duarte Mendes warned him they could spoil the sale.
- [x] On the page: Rui tells Ines why he stays on the salina: Graça is buried in the village cemetery, and the pan is the one she carried water to every morning.
- [x] On the page: Ines walks to the chapel at dusk, finds it locked with a churchwarden's notice on the door that the chapel is closed until Easter, and decides to find who holds the key.
- [x] On the page: thread "t-nogueira-books" (Does Nogueira suspect something in the old books, given he asked if Ines thought he should see them?) is resolved
- [x] Chapter 8 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 8 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-007
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-009.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-009",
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
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 85,
          "quote": "I stood at that gate at four in the morning and lay in the reeds and said nothing for twenty-five years.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 123,
          "quote": "I watch to see if anybody from the village goes down to that gate house again, after dark, with a light.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 147,
          "quote": "I could not let it be dark. I filled the bowl. I struck three matches because the first two went out in the draught.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 183,
          "quote": "And of course Rui Matos would be looked after. His shed, the lease, all of it. I mention it as a courtesy.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 253,
          "quote": "Under it lay a long black key with a faded green ribbon looped through the bow.",
          "quote_check": "passed"
        },
        {
          "index": 6,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 115,
          "quote": "At four in the morning there was a light at the gate house. A lantern, small and yellow, behind the shutter.",
          "quote_check": "passed"
        },
        {
          "index": 7,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 85,
          "quote": "I stood at that gate at four in the morning and lay in the reeds and said nothing for twenty-five years.",
          "quote_check": "passed"
        },
        {
          "index": 8,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 253,
          "quote": "Under it lay a long black key with a faded green ribbon looped through the bow.",
          "quote_check": "passed"
        },
        {
          "index": 9,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 123,
          "quote": "I watch to see if anybody from the village goes down to that gate house again, after dark, with a light.",
          "quote_check": "passed"
        },
        {
          "index": 10,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 147,
          "quote": "I filled the bowl. I struck three matches because the first two went out in the draught.",
          "quote_check": "passed"
        },
        {
          "index": 11,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Verified and confirmed by independent agents; quote on page.",
          "file": "books/the-salt-ledger/manuscript/ch-09.md",
          "line": 85,
          "quote": "So I said the tide was making.",
          "quote_check": "passed"
        },
        {
          "index": 12,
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
Threads planted: none · threads paid: t-lurdes, t-amadeu, t-clara-key, t-lurdes-watch, t-lamp-oil, t-pires-flight.

## Plan
1. Ines takes the tagged hasp to Amadeu Pires at the Comporta Grande and asks whose lock it was; that night he comes to her kitchen and tells her that he and Benedita were at the gate at four in the morning and saw Duarte Mendes open it; he admits he walked away from Ines at the Comporta Grande and said the tide was making when it was not because he had been at the gate and feared the village would learn it.
2. Ines asks Dona Lurdes what she saw on the night of 9 November 1974, and Lurdes answers that she saw the gate house light at four in the morning and heard Duarte's boat, and says she has watched from her window ever since to see whether anyone from the village would come to the gate house again.
3. Lurdes admits she filled Benedita's lamp with oil and struck the three matches on the sill the first night after the funeral, to keep the window from going dark.
4. Duarte visits Ines and raises his offer for the pan; Rui's lease is mentioned as a courtesy.
5. Ines tells Clara that Amadeu named her father and asks for the chapel key; Clara remembers aloud that her father came home at dawn that day with wet boots, refuses the key, and later Ines finds it under a lump of salt on the pan table.

## Acceptance Criteria
- [x] On the page: Ines takes the tagged hasp to Amadeu Pires at the Comporta Grande and asks whose lock it was; that night he comes to her kitchen and tells her that he and Benedita were at the gate at four in the morning and saw Duarte Mendes open it; he admits he walked away from Ines at the Comporta Grande and said the tide was making when it was not because he had been at the gate and feared the village would learn it.
- [x] On the page: Ines asks Dona Lurdes what she saw on the night of 9 November 1974, and Lurdes answers that she saw the gate house light at four in the morning and heard Duarte's boat, and says she has watched from her window ever since to see whether anyone from the village would come to the gate house again.
- [x] On the page: Lurdes admits she filled Benedita's lamp with oil and struck the three matches on the sill the first night after the funeral, to keep the window from going dark.
- [x] On the page: Duarte visits Ines and raises his offer for the pan; Rui's lease is mentioned as a courtesy.
- [x] On the page: Ines tells Clara that Amadeu named her father and asks for the chapel key; Clara remembers aloud that her father came home at dawn that day with wet boots, refuses the key, and later Ines finds it under a lump of salt on the pan table.
- [x] On the page: thread "t-lurdes" (Dona Lurdes, the neighbour who saw the gate house light that night) is resolved
- [x] On the page: thread "t-amadeu" (Amadeu, the old gate keeper who will not talk) is resolved
- [x] On the page: thread "t-clara-key" (Clara's spare key to the chapel) is resolved
- [x] On the page: thread "t-lurdes-watch" (who Lurdes is watching for from her window) is resolved
- [x] On the page: thread "t-lamp-oil" (who filled the lamp and set the three burnt matches) is resolved
- [x] On the page: thread "t-pires-flight" (Why did Amadeu Pires walk away when asked who had the gate on 9 November 1974, and claim the tide was making when it was not?) is resolved
- [x] Chapter 9 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 9 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-008
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-010.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-010",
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
          "evidence": "Ines at the kitchen table sets the Luz Sunday sums beside Aurelio's words and concludes the spare coin went into a slotted lid (the box).",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 9,
          "quote": "She had put what she could spare into something that took it without writing her name.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Chapel opened at night, bare nail, box in vestry press carried before the funeral and sealed with red wax; three keys; shut until Easter; she breaks the seal.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 29,
          "quote": "into the press, before ever the funeral, and had pressed his own red wax council seal on the cord",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Seam felt in lining, page found sewn inside.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 45,
          "quote": "Someone had sewn the lining shut over something flat.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Page entry for 9 Nov: Duarte opens gate, to save his pans; Benedita's whereabouts; Monday note explained.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 59,
          "quote": "He said it was to save his pans.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Page matched to hasp tag/cut and water record (line 65), winch/lock record, chain cut note, Do not dig = peace of the village, page kept, DUARTE MENDES written under Who has a key?",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 99,
          "quote": "I meant the ground we stand on, which is the peace of this village. I kept it by hiding this.",
          "quote_check": "passed"
        },
        {
          "index": 6,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "21 February is the day Benedita meant to carry the page out; cross was her own.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 109,
          "quote": "She had crossed the day herself, on a calendar, in a kitchen where no one saw.",
          "quote_check": "passed"
        },
        {
          "index": 7,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Keep this dry at the back door; kept 25 years; should have let her keep what she saw; Duarte took every key the morning the priest died.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 31,
          "quote": "He had taken every one of them that same morning the priest died, all within two hours, to make sure the sealed box stayed shut.",
          "quote_check": "passed"
        },
        {
          "index": 8,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Page explains Pan flooded with no coins and the pan's memory rule.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 77,
          "quote": "The book is the pan's memory and I will have no hand in it but mine.",
          "quote_check": "passed"
        },
        {
          "index": 9,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Ines asks Clara why; Clara answers; light was Duarte's man searching (re-verified after wording fix tying cut to days before the burial).",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 177,
          "quote": "It was Duarte's man, with a light, looking for the page.",
          "quote_check": "passed"
        },
        {
          "index": 10,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Torn page found and fitted to the stub.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 51,
          "quote": "The fibres met, even the curl in the corner.",
          "quote_check": "passed"
        },
        {
          "index": 11,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Hasp matched to page; hasp, grease, path explained as Benedita's.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 93,
          "quote": "So the flattened path through the nettles was hers.",
          "quote_check": "passed"
        },
        {
          "index": 12,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Aurelio's words interpreted and borne out by the box.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 5,
          "quote": "Where people leave what they can spare.",
          "quote_check": "passed"
        },
        {
          "index": 13,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Seal shown, Easter rule shown, seal broken by Ines.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 35,
          "quote": "She broke it.",
          "quote_check": "passed"
        },
        {
          "index": 14,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Sunday sums marked Luz tied to the box.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 9,
          "quote": "She had put what she could spare into something that took it without writing her name.",
          "quote_check": "passed"
        },
        {
          "index": 15,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Cross explained as Benedita's own promise.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 109,
          "quote": "She had crossed the day herself, on a calendar, in a kitchen where no one saw.",
          "quote_check": "passed"
        },
        {
          "index": 16,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Page explains Pan flooded with no coins.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 77,
          "quote": "I put no coins in the margin because the only coins I had that day were the ones I could not spare.",
          "quote_check": "passed"
        },
        {
          "index": 17,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Page gives her rule: the pan's memory, no hand but hers.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 77,
          "quote": "If a page can go, a figure can be changed. If a figure can be changed, the water has no witness.",
          "quote_check": "passed"
        },
        {
          "index": 18,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "rejected",
          "evidence": "Refutation rejected: it rests only on the thread title's word 'afternoon'; the page, ch-09 and bible/timeline all fix the opening at 4 a.m. on 9 Nov 1974, so the chapter correctly follows canon; who (Duarte) and why (to save his pans) are answered on the page.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 59,
          "quote": "At four Duarte Mendes opened the door of the gate house and worked the winch and lifted the Comporta Grande on the ebb.",
          "quote_check": "passed"
        },
        {
          "index": 19,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Page gives her whereabouts and why only the Monday note.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 71,
          "quote": "Monday Duarte Mendes came to my door in his good coat and did not come in.",
          "quote_check": "passed"
        },
        {
          "index": 20,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Benedita greased and oiled; path hers.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 93,
          "quote": "The grease was hers, and the oiled lock.",
          "quote_check": "passed"
        },
        {
          "index": 21,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Chain cut by Duarte's man to search for the page.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 97,
          "quote": "I know whose man did that. He was looking for this.",
          "quote_check": "passed"
        },
        {
          "index": 22,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Name written: DUARTE MENDES.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 119,
          "quote": "DUARTE MENDES.",
          "quote_check": "passed"
        },
        {
          "index": 23,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Do not dig = the peace of the village.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 99,
          "quote": "I meant the ground we stand on, which is the peace of this village.",
          "quote_check": "passed"
        },
        {
          "index": 24,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Keys taken to keep the sealed box shut; contents revealed.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 31,
          "quote": "He took them for what stood in a press.",
          "quote_check": "passed"
        },
        {
          "index": 25,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Torn page given at back door, Keep this dry.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 73,
          "quote": "gave it into his hands, and said, Keep this dry.",
          "quote_check": "passed"
        },
        {
          "index": 26,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "What she saw: Duarte lifting the gate.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 59,
          "quote": "At four Duarte Mendes opened the door of the gate house and worked the winch and lifted the Comporta Grande on the ebb.",
          "quote_check": "passed"
        },
        {
          "index": 27,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Sacristan carried the box at Duarte's word; now in vestry press.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 29,
          "quote": "into the press, before ever the funeral",
          "quote_check": "passed"
        },
        {
          "index": 28,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Closure reason and key holders on the page.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 31,
          "quote": "The chapel shut until Easter, the box in the dark, the keys in one pocket.",
          "quote_check": "passed"
        },
        {
          "index": 29,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Clara put the key down with salt on it.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 139,
          "quote": "I put it on the table and I put a piece of salt on it, and I went up the bank and did not look.",
          "quote_check": "passed"
        },
        {
          "index": 30,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Light carried by Duarte's man, not Pires.",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 177,
          "quote": "He walks differently.",
          "quote_check": "passed"
        },
        {
          "index": 31,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Fresh run of node .sir/kits/book/bin/book-check.js chapter CH-010 exit 0: chapter 10: 0 error(s), 9 warning(s).",
          "file": "books/the-salt-ledger/manuscript/ch-10.md",
          "line": 35,
          "quote": "She broke it.",
          "quote_check": "passed"
        }
      ]
    }
  ]
}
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
Threads planted: none · threads paid: t-stub, t-cut-hasp, t-aurelio-words, t-box-seal, t-sunday-margins, t-calendar-cross, t-nov10-entry, t-benedita-rule, t-who-opened-gate, t-benedita-evening, t-winch-greased, t-chain-cut, t-ines-name, t-aurelio-warning, t-duarte-keys, t-aurelio-kept, t-benedita-saw, t-box-removed, t-chapel-closed, t-key-under-salt, t-gate-light-recent.

## Plan
1. At the kitchen table Ines sets the Sunday coin sums marked to the Luz in the ledger beside Father Aurelio's words and concludes that the place where people leave what they can spare is the chapel's donation box.
2. At night Ines unlocks the chapel with Clara's key and finds the pillar nail bare; the box is in the vestry press behind the altar, where Duarte had the sacristan carry it before the funeral and put his council seal of red wax on it, and the chapel is closed until Easter so that the box and the three keys (the priest's, the sacristan's, Clara's) stay in his hands; Ines breaks the seal.
3. Ines feels a stitched seam in the box's cloth lining and finds the torn ledger page sewn inside.
4. She reads Benedita's entry for 9 November 1974: Duarte Mendes opened the Comporta Grande before the surge, saying it was to save his pans, and where Benedita herself was that evening and why she wrote only the Monday note afterwards.
5. She matches the page to the cut hasp and to her water record, and closes the box, keeping the page; the page also says that Benedita greased the winch and oiled the gate house lock every winter to keep proof that the gate could be worked, that Duarte's man cut the gate chain after her death to search for the page and hung the old lock back to hide it, and that Father Aurelio's warning not to dig meant the ground of the village's peace, which he kept by hiding the page; Ines writes Duarte's name under the ringed question Who has a key?.
6. From the page Ines learns what Benedita gave Father Aurelio at his back door and why he kept it dry in the box for twenty-five years, what Benedita saw at the gate that Aurelio says he should have let her keep, and that Duarte took every chapel key the morning the priest died to make sure the sealed box stayed shut.
7. Ines sees that the 21 February crossed on Benedita's kitchen calendar is the day Benedita meant to carry the page to the chapel box, and understands that the cross was Benedita's own.
8. Ines reads in Benedita's page why the ledger's entry for 10 November 1974 says only "Pan flooded" with no coins, and why Benedita let no one touch the ledger: it was the pan's memory and held the evidence against Duarte.
9. Ines asks Clara why she left the chapel key under the lump of salt, and Clara answers; the torn page and the cut chain show Ines that the light Lurdes saw in the gate house three weeks before the funeral was carried by Duarte's man when he cut the chain to search for the page.

## Acceptance Criteria
- [x] On the page: At the kitchen table Ines sets the Sunday coin sums marked to the Luz in the ledger beside Father Aurelio's words and concludes that the place where people leave what they can spare is the chapel's donation box.
- [x] On the page: At night Ines unlocks the chapel with Clara's key and finds the pillar nail bare; the box is in the vestry press behind the altar, where Duarte had the sacristan carry it before the funeral and put his council seal of red wax on it, and the chapel is closed until Easter so that the box and the three keys (the priest's, the sacristan's, Clara's) stay in his hands; Ines breaks the seal.
- [x] On the page: Ines feels a stitched seam in the box's cloth lining and finds the torn ledger page sewn inside.
- [x] On the page: She reads Benedita's entry for 9 November 1974: Duarte Mendes opened the Comporta Grande before the surge, saying it was to save his pans, and where Benedita herself was that evening and why she wrote only the Monday note afterwards.
- [x] On the page: She matches the page to the cut hasp and to her water record, and closes the box, keeping the page; the page also says that Benedita greased the winch and oiled the gate house lock every winter to keep proof that the gate could be worked, that Duarte's man cut the gate chain after her death to search for the page and hung the old lock back to hide it, and that Father Aurelio's warning not to dig meant the ground of the village's peace, which he kept by hiding the page; Ines writes Duarte's name under the ringed question Who has a key?.
- [x] On the page: Ines sees that the 21 February crossed on Benedita's kitchen calendar is the day Benedita meant to carry the page to the chapel box, and understands that the cross was Benedita's own.
- [x] On the page: From the page Ines learns what Benedita gave Father Aurelio at his back door and why he kept it dry in the box for twenty-five years, what Benedita saw at the gate that Aurelio says he should have let her keep, and that Duarte took every chapel key the morning the priest died to make sure the sealed box stayed shut.
- [x] On the page: Ines reads in Benedita's page why the ledger's entry for 10 November 1974 says only "Pan flooded" with no coins, and why Benedita let no one touch the ledger: it was the pan's memory and held the evidence against Duarte.
- [x] On the page: Ines asks Clara why she left the chapel key under the lump of salt, and Clara answers; the torn page and the cut chain show Ines that the light Lurdes saw in the gate house three weeks before the funeral was carried by Duarte's man when he cut the chain to search for the page.
- [x] On the page: thread "t-stub" (The salt ledger with one page torn out) is resolved
- [x] On the page: thread "t-cut-hasp" (The cut padlock hasp tagged Nov 74 in the gate house) is resolved
- [x] On the page: thread "t-aurelio-words" (Father Aurelio's last words about where people leave what they can spare) is resolved
- [x] On the page: thread "t-box-seal" (The donation box is sealed and opened only by the council at Easter) is resolved
- [x] On the page: thread "t-sunday-margins" (The ledger's Sunday coin sums marked to the Luz) is resolved
- [x] On the page: thread "t-calendar-cross" (why the twenty-first of February is crossed on Benedita's calendar) is resolved
- [x] On the page: thread "t-nov10-entry" (Why does the 10 November 1974 entry read only Pan flooded, with no coins?) is resolved
- [x] On the page: thread "t-benedita-rule" (Why did Benedita let no one touch the ledger and call it the pan's memory?) is resolved
- [x] On the page: thread "t-who-opened-gate" (Who opened the Comporta Grande gate on the afternoon of 9 November 1974, and why?) is resolved
- [x] On the page: thread "t-benedita-evening" (Where was Benedita on the evening of 9 November 1974, and why did she write only the Monday note?) is resolved
- [x] On the page: thread "t-winch-greased" (Who keeps the gate house winch greased and the padlock oiled, and who walks the flattened path to its door?) is resolved
- [x] On the page: thread "t-chain-cut" (Who cut the gate chain a few weeks ago and hung the old lock back on it to hide the cut?) is resolved
- [x] On the page: thread "t-ines-name" (Whose name did Ines write under the ringed question Who has a key?) is resolved
- [x] On the page: thread "t-aurelio-warning" (What ground has Father Aurelio seen go, that he tells Ines not to dig?) is resolved
- [x] On the page: thread "t-duarte-keys" (Why did Duarte rush to take every chapel key within two hours of the priest's death, and what is he securing?) is resolved
- [x] On the page: thread "t-aurelio-kept" (What did Benedita give Father Aurelio at his back door, which he kept dry for twenty-five years?) is resolved
- [x] On the page: thread "t-benedita-saw" (What did Benedita see, that Aurelio says he should have let her keep?) is resolved
- [x] On the page: thread "t-box-removed" (Who took the donation box down from the chapel pillar before the funeral, and where is it now?) is resolved
- [x] On the page: thread "t-chapel-closed" (Why has Duarte closed the chapel until Easter for the safekeeping of its contents, and who now holds which key?) is resolved
- [x] On the page: thread "t-key-under-salt" (Who left the long black chapel key under the lump of salt on the pan table) is resolved
- [x] On the page: thread "t-gate-light-recent" (Who carried a light into the gate house three weeks before Benedita's funeral) is resolved
- [x] Chapter 10 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
  - enumerate: `node .sir/kits/book/bin/book-check.js chapter 10 --book the-salt-ledger`

All criteria verified 2026-10-19.

## Depends on
CH-009
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-011.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-011",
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
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 31,
          "quote": "The old one, the plum-coloured one, I took home to keep it safe, the day she was buried. It is stopped at ten past seven.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 71,
          "quote": "Aurelio told me. In January, when he was already ill. He said Benedita meant to put her page where I could not reach it.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 123,
          "quote": "The envelope smelled of the machine, and the cooperative's stamp was on its flap.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 111,
          "quote": "Clara looked at the lamp in the window, burning.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 149,
          "quote": "She would read the page at the meeting.",
          "quote_check": "passed"
        },
        {
          "index": 6,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 161,
          "quote": "carried it out of the nave into the vestry press, under his orders.",
          "quote_check": "passed"
        },
        {
          "index": 7,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 207,
          "quote": "and I signed a note. It says I owe it on demand, and that the lease may end the day I am behind. He keeps it in the safe at the office.",
          "quote_check": "passed"
        },
        {
          "index": 8,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 79,
          "quote": "Not for three times. Not for ten.",
          "quote_check": "passed"
        },
        {
          "index": 9,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 211,
          "quote": "I would rather have the page read.",
          "quote_check": "passed"
        },
        {
          "index": 10,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 133,
          "quote": "She read down the right, past the ninth, past the tenth, to where her eyes had always stopped.",
          "quote_check": "passed"
        },
        {
          "index": 11,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 169,
          "quote": "She had the face of a day's work done. Her mouth was easy.",
          "quote_check": "passed"
        },
        {
          "index": 12,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 15,
          "quote": "I knew she kept a book. I never saw inside it.",
          "quote_check": "passed"
        },
        {
          "index": 13,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 25,
          "quote": "She raked this pan beside Benedita, the last years, when Benedita's wrists would not take the weight.",
          "quote_check": "passed"
        },
        {
          "index": 14,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 19,
          "quote": "He wished me to know the lease could be closed on me.",
          "quote_check": "passed"
        },
        {
          "index": 15,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 31,
          "quote": "If Duarte learned her key was found, he would come for the book, and for you.",
          "quote_check": "passed"
        },
        {
          "index": 16,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 111,
          "quote": "So I walked. That is all it was.",
          "quote_check": "passed"
        },
        {
          "index": 17,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 31,
          "quote": "So I hung a new one on the nail, and no one noticed.",
          "quote_check": "passed"
        },
        {
          "index": 18,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 53,
          "quote": "These had never worked a pan. They had only owned one.",
          "quote_check": "passed"
        },
        {
          "index": 19,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 111,
          "quote": "The night of the supper. You put the bag down on the chest in our hall, and I touched it, and I knew by the weight that it was not tide tables.",
          "quote_check": "passed"
        },
        {
          "index": 20,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 157,
          "quote": "Twenty-five years I have wiped the stone with a cloth on Saturdays, and set the jar.",
          "quote_check": "passed"
        },
        {
          "index": 21,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 71,
          "quote": "A pan with a long book can spoil a sale, if the wrong person reads it.",
          "quote_check": "passed"
        },
        {
          "index": 22,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 161,
          "quote": "On the funeral morning, early, I stood by the corner with this can and watched through the door.",
          "quote_check": "passed"
        },
        {
          "index": 23,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 207,
          "quote": "the lease may end the day I am behind",
          "quote_check": "passed"
        },
        {
          "index": 24,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "skipped",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 1,
          "quote": "# Chapter 11: The offer",
          "quote_check": "passed"
        },
        {
          "index": 25,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "Independent verifier PASS and refuter CONFIRMED (ACs 3 and 6 repaired once and re-verified); see quote.",
          "file": "books/the-salt-ledger/manuscript/ch-11.md",
          "line": 117,
          "quote": "is Jaime Sousa. He works the sheds.",
          "quote_check": "passed"
        }
      ]
    }
  ]
}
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
Threads planted: none · threads paid: t-duarte-offer, t-rui-lease, t-leonor, t-benedita-death, t-rui-ledger, t-rake-hand, t-green-padlock, t-rui-secret, t-clara-silence, t-new-clock, t-duarte-hands, t-clara-knows, t-plaque-keeper, t-duarte-warned, t-marigolds-changed, t-duarte-friday, t-duartes-man, t-broken-seal.

## Plan
1. Rui tells Ines what he knew about the ledger and the gate house all along, why he stilled and shortened his stroke when she first asked, and that he kept silent because of his lease; he adds that Duarte fitted the new brass padlock to the green-door shed that winter to show him the lease could be closed on him, and that the pale hollow in the rake shaft was worn by Graça, who raked this pan beside Benedita until she died; he also says he took Benedita's stopped clock home to keep it safe and hung a new tin clock on its nail so no one would notice, and that he begged her to show the hasp to no one because he feared Duarte would learn Benedita's key was found.
2. Ines tells Rui she has found the page; that afternoon Duarte, who as churchwarden has found the council seal on the donation box broken, comes to the pan and offers three times the price of the pan, and the cancellation of Rui's lease debts, for the page. He lets slip that he warned Nogueira weeks before Benedita died because Father Aurelio had told him Benedita meant to put her page where he could not reach it.
3. Ines refuses, and Rui, whose lease is now at risk, copies the page at the cooperative office.
4. Clara goes to confront her father at his house, and comes back to tell Ines she will not stop her, and that she went silent at the pan because she had known since the hall that the ledger held something against her father; Ines sees that the pale ring band on Duarte's scrubbed, uncalloused hands is where he wore his ring until the flood, and that the hands never worked a pan.
5. Ines goes to the plaque at the chapel, says her mother's name aloud, and decides to read the page at the meeting.
6. Dona Lurdes tells Ines that she is the one who keeps the memorial plaque clean and sets marigolds beneath it, that she changed them early on the funeral morning before the rain and saw the sacristan carry the donation box out of the chapel under Duarte's orders, and what she saw in Benedita's face when she found her: that Benedita had died at peace, with the page already hidden and the lamp ready to be lit.
7. Ines gives Duarte her answer to his raised offer before his Friday deadline, and learns from Rui what lies behind the veiled warning about the lease.
8. Duarte names the broken council seal on the donation box at the pan, and Rui or Clara names the man of Duarte's who cut the gate chain and searched the gate house with a light.

## Acceptance Criteria
- [x] On the page: Rui tells Ines what he knew about the ledger and the gate house all along, why he stilled and shortened his stroke when she first asked, and that he kept silent because of his lease; he adds that Duarte fitted the new brass padlock to the green-door shed that winter to show him the lease could be closed on him, and that the pale hollow in the rake shaft was worn by Graça, who raked this pan beside Benedita until she died; he also says he took Benedita's stopped clock home to keep it safe and hung a new tin clock on its nail so no one would notice, and that he begged her to show the hasp to no one because he feared Duarte would learn Benedita's key was found.
- [x] On the page: Ines tells Rui she has found the page; that afternoon Duarte, who as churchwarden has found the council seal on the donation box broken, comes to the pan and offers three times the price of the pan, and the cancellation of Rui's lease debts, for the page. He lets slip that he warned Nogueira weeks before Benedita died because Father Aurelio had told him Benedita meant to put her page where he could not reach it.
- [x] On the page: Ines refuses, and Rui, whose lease is now at risk, copies the page at the cooperative office.
- [x] On the page: Clara goes to confront her father at his house, and comes back to tell Ines she will not stop her, and that she went silent at the pan because she had known since the hall that the ledger held something against her father; Ines sees that the pale ring band on Duarte's scrubbed, uncalloused hands is where he wore his ring until the flood, and that the hands never worked a pan.
- [x] On the page: Ines goes to the plaque at the chapel, says her mother's name aloud, and decides to read the page at the meeting.
- [x] On the page: Dona Lurdes tells Ines that she is the one who keeps the memorial plaque clean and sets marigolds beneath it, that she changed them early on the funeral morning before the rain and saw the sacristan carry the donation box out of the chapel under Duarte's orders, and what she saw in Benedita's face when she found her: that Benedita had died at peace, with the page already hidden and the lamp ready to be lit.
- [x] On the page: Ines gives Duarte her answer to his raised offer before his Friday deadline, and learns from Rui what lies behind the veiled warning about the lease.
- [x] On the page: thread "t-duarte-offer" (Duarte offers to buy the pan himself, and quickly) is resolved
- [x] On the page: thread "t-rui-lease" (Rui rents Duarte's storage and risks it by helping) is resolved
- [x] On the page: thread "t-leonor" (Ines has not visited her mother's name on the plaque) is resolved
- [x] On the page: thread "t-benedita-death" (what Lurdes saw in Benedita's face that the notary did not) is resolved
- [x] On the page: thread "t-rui-ledger" (What does Rui know about the ledger and the gate house, given he stilled and shortened his stroke when asked?) is resolved
- [x] On the page: thread "t-rake-hand" (Whose hand wore the hollow in the rake shaft, and why is it not Benedita's or Rui's?) is resolved
- [x] On the page: thread "t-green-padlock" (Why did Duarte put a new brass padlock on the green-door shed that Rui rents, that winter?) is resolved
- [x] On the page: thread "t-rui-secret" (Why does Rui beg Ines to show the hasp to no one in the village, and what does he not know of it all?) is resolved
- [x] On the page: thread "t-clara-silence" (Why did Clara come to say leave it alone, and why did she go without a word when Ines accused her father?) is resolved
- [x] On the page: thread "t-new-clock" (Why has Rui hung a new tin clock at the pan hut?) is resolved
- [x] On the page: thread "t-duarte-hands" (Why does Duarte's thumb test the stem of his glass like an edge, and why do his scrubbed hands bear a pale ring band but no calluses?) is resolved
- [x] On the page: thread "t-clara-knows" (What does Clara know of the ledger, given she touched the bag where it lay and held Ines's eyes too long?) is resolved
- [x] On the page: thread "t-plaque-keeper" (Who keeps the memorial plaque clean and sets marigolds beneath it?) is resolved
- [x] On the page: thread "t-duarte-warned" (Why did Duarte warn Nogueira, weeks before Benedita died, that a pan with a long book can spoil a sale?) is resolved
- [x] On the page: thread "t-marigolds-changed" (Who changed the plaque's marigolds early on the funeral morning, before the rain?) is resolved
- [x] On the page: thread "t-duarte-friday" (Will Ines answer Duarte's raised offer by Friday, and what is behind his warning about Rui's lease) is resolved
- [x] Chapter 11 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
- [x] On the page: Duarte names the broken council seal on the donation box at the pan, and Rui or Clara names the man of Duarte's who cut the gate chain and searched the gate house with a light.

All criteria verified 2026-10-19.

## Depends on
CH-010
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-012.acs.json' <<'SIR_BOOK_EOF'
{
  "task_id": "CH-012",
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
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 47,
          "quote": "The man my grandmother names,\" said Ines, \"is Duarte Mendes. He opened the Comporta Grande to save his pans.",
          "quote_check": "passed"
        },
        {
          "index": 2,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 139,
          "quote": "He looked at no one. He walked down the aisle between the benches at a steady pace, past the foremen, past Jaime Sousa, who moved his boots to let him go by, past Rui at the door.",
          "quote_check": "passed"
        },
        {
          "index": 3,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 155,
          "quote": "She understood it now. It was not the oil. It was the light.",
          "quote_check": "passed"
        },
        {
          "index": 4,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 189,
          "quote": "Beside her Rui drew his stroke. The two heads moved together down the bed, and behind them the ridge of the first salt lay in the sun.",
          "quote_check": "passed"
        },
        {
          "index": 5,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 171,
          "quote": "I am not selling the salina. Not to Sal do Sul. Not to anyone.",
          "quote_check": "passed"
        },
        {
          "index": 6,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 61,
          "quote": "I was on my face in the wet fifteen steps from him and I saw him lift it.",
          "quote_check": "passed"
        },
        {
          "index": 7,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 151,
          "quote": "She struck the match and lit it, and turned the wick up to the height she had found it at the first night, and set the chimney. The flame stood.",
          "quote_check": "passed"
        },
        {
          "index": 8,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 117,
          "quote": "The Junta's chair cleared his throat and said that, in the circumstances, the proposal for the sluice stood in a different light and would not be put to the vote tonight.",
          "quote_check": "passed"
        },
        {
          "index": 9,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 155,
          "quote": "She understood it now. It was not the oil. It was the light.",
          "quote_check": "passed"
        },
        {
          "index": 10,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 1,
          "quote": "# Chapter 12: The meeting",
          "quote_check": "passed"
        },
        {
          "index": 11,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 61,
          "quote": "\"The hours are right,\" he said. His voice was rough and louder than he meant it.",
          "quote_check": "passed"
        },
        {
          "index": 12,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 181,
          "quote": "I will not be back on the fifteenth.",
          "quote_check": "passed"
        },
        {
          "index": 13,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 107,
          "quote": "Every one of the eleven families agreed to call a man's choice weather, mine among them, and I will not ask the others to carry what I would not.",
          "quote_check": "passed"
        },
        {
          "index": 14,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 69,
          "quote": "Look at his hands. He has scrubbed them since that night, raw and pale, and the band is the one mark that will not wash off.",
          "quote_check": "passed"
        },
        {
          "index": 15,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 139,
          "quote": "Duarte did not answer. His hand did not go to the key of the safe. The note was not called in, and its hold on Rui's lease was gone.",
          "quote_check": "passed"
        },
        {
          "index": 16,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 87,
          "quote": "He did not rise to deny it. He did not speak.",
          "quote_check": "passed"
        },
        {
          "index": 17,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 101,
          "quote": "He kept his silence to the end. All he told Duarte Mendes was what he told us all. The roof, and the bread for the poor.",
          "quote_check": "passed"
        },
        {
          "index": 18,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 121,
          "quote": "He stopped at the first bench, took the two sheets out, and laid one in Lurdes's hands.",
          "quote_check": "passed"
        },
        {
          "index": 19,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 69,
          "quote": "It was on my floor.",
          "quote_check": "passed"
        },
        {
          "index": 20,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 139,
          "quote": "The note was not called in, and its hold on Rui's lease was gone.",
          "quote_check": "passed"
        },
        {
          "index": 21,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 87,
          "quote": "He did not rise to deny it. He did not speak. After a time he looked at his boots.",
          "quote_check": "passed"
        },
        {
          "index": 22,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 101,
          "quote": "If Duarte thought of a page he thought it himself. He guessed.",
          "quote_check": "passed"
        },
        {
          "index": 23,
          "verdict": "PASS",
          "method": "verifier+refuter",
          "refuter": "confirmed",
          "evidence": "verified and refuter-confirmed; AC14/15/20 after one repair",
          "file": "books/the-salt-ledger/manuscript/ch-12.md",
          "line": 121,
          "quote": "He stopped at the first bench, took the two sheets out, and laid one in Lurdes's hands.",
          "quote_check": "passed"
        }
      ]
    }
  ]
}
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
Threads planted: none · threads paid: t-sale, t-lamp, t-meeting, t-lamp-wish, t-pires-hall, t-page-reading, t-eleven-families, t-duarte-ring, t-rui-note, t-jaime-sousa, t-aurelio-leak, t-copies.

## Plan
1. At the village meeting on Saturday 3 April Ines reads the torn page aloud and names Duarte Mendes as the man who opened the gate to save his pans.
2. Amadeu and Dona Lurdes stand to confirm the hours; Duarte says nothing and leaves the hall.
3. That night, Easter Eve, Ines lights Benedita's lamp in the window and understands why Benedita asked the notary that it never be left empty: the window was to stay lit for the night the gate was opened.
4. On Easter morning Ines tells Dr. Figueira by telephone that she is not selling the salina and will not be back in Lisbon on the fifteenth, then rakes the first salt of the season beside Rui, the chapter ending on the raked salt.
6. Amadeu Pires, who swore he would not speak in the hall, stands and says in the hall what he saw at the gate.
6. Clara hears Benedita's page read in the hall with the others and stands beside Ines when it is read; from what the page and the village answer, Ines names which of the eleven families agreed to call a man's choice weather and who in the village knew.
7. Amadeu Pires says in the hall that on the Monday after the flood he found Duarte's ring in the gate house beside the winch, answering where Duarte's ring went and why his hands have been scrubbed ever since.
8. Duarte does not call in Rui's note: Dona Lurdes and the families who hear the page say they will stand surety for Rui's debt, so the note held in the office safe cannot be used against him or his lease.
9. Clara names Jaime Sousa in the hall as the man who cut the gate chain and searched the gate house with a light on her father's coat, and he does not rise to deny it.
10. Dona Lurdes or Amadeu says that Father Aurelio kept his silence to the end and told Duarte only the roof and the bread for the poor, so Duarte's claim that Aurelio told him of the page was his own guess.
11. Rui hands the cooperative copies of the page to the families after Ines reads, so that the page itself and its copies are safe from Duarte and no one can take them before the meeting ends.

## Acceptance Criteria
- [x] On the page: At the village meeting on Saturday 3 April Ines reads the torn page aloud and names Duarte Mendes as the man who opened the gate to save his pans.
- [x] On the page: Amadeu and Dona Lurdes stand to confirm the hours; Duarte says nothing and leaves the hall.
- [x] On the page: That night, Easter Eve, Ines lights Benedita's lamp in the window and understands why Benedita asked the notary that it never be left empty: the window was to stay lit for the night the gate was opened.
- [x] On the page: On Easter morning Ines tells Dr. Figueira by telephone that she is not selling the salina and will not be back in Lisbon on the fifteenth, then rakes the first salt of the season beside Rui, the chapter ending on the raked salt.
- [x] On the page: thread "t-sale" (Ines means to sign the sale and leave by Easter) is resolved
- [x] On the page: Amadeu Pires, who swore he would not speak in the hall, stands and says in the hall what he saw at the gate.
- [x] On the page: thread "t-lamp" (Benedita's lamp in the kitchen window) is resolved
- [x] On the page: thread "t-meeting" (The village meeting before Easter on Duarte's plan to rebuild the old sluice) is resolved
- [x] On the page: thread "t-lamp-wish" (Why did Benedita ask the notary that the lamp never be left empty?) is resolved
- [x] Chapter 12 passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)
- [x] On the page: thread "t-pires-hall" (Will Amadeu Pires repeat his account in the village hall) is resolved
- [x] On the page: Ines answers the open question of her Lisbon post and the fifteenth return date (planted in chapters 1 and 2): she tells Lisbon she will not return
- [x] On the page: Clara hears Benedita's page read in the hall with the others and stands beside Ines when it is read; from what the page and the village answer, Ines names which of the eleven families agreed to call a man's choice weather and who in the village knew.
- [x] On the page: Amadeu Pires says in the hall that on the Monday after the flood he found Duarte's ring in the gate house beside the winch, answering where Duarte's ring went and why his hands have been scrubbed ever since.
- [x] On the page: Duarte does not call in Rui's note: Dona Lurdes and the families who hear the page say they will stand surety for Rui's debt, so the note held in the office safe cannot be used against him or his lease.
- [x] On the page: Clara names Jaime Sousa in the hall as the man who cut the gate chain and searched the gate house with a light on her father's coat, and he does not rise to deny it.
- [x] On the page: Dona Lurdes or Amadeu says that Father Aurelio kept his silence to the end and told Duarte only the roof and the bread for the poor, so Duarte's claim that Aurelio told him of the page was his own guess.
- [x] On the page: Rui hands the cooperative copies of the page to the families after Ines reads, so that the page itself and its copies are safe from Duarte and no one can take them before the meeting ends.
- [x] On the page: thread "t-duarte-ring" planted in chapter 11 is resolved
- [x] On the page: thread "t-rui-note" planted in chapter 11 is resolved
- [x] On the page: thread "t-jaime-sousa" planted in chapter 11 is resolved
- [x] On the page: thread "t-aurelio-leak" planted in chapter 11 is resolved
- [x] On the page: thread "t-copies" planted in chapter 11 is resolved

All criteria verified 2026-10-19.

## Depends on
CH-011
SIR_BOOK_EOF
mkdir -p 'work/tasks'
cat > 'work/tasks/CH-013.md' <<'SIR_BOOK_EOF'
# CH-013 — Revise: calendar, the Faro signing and the ch-03/04 object slips

## Goal
Make the book's calendar agree with itself and fix the ch-03/ch-04 slips found by the final continuity pass. Calendar anchors (the page already fixes most): ch-03 is Thursday 25 March 1999 (Faro), ch-04 Friday 26 March (ch-04:157-159 'A week from tomorrow is the third of April'), ch-05 Saturday 27, ch-06 Sunday 28, Father Aurelio dies in the small hours of Monday 29 March, his funeral is Tuesday 30 March (so ch-08:3 'on the third morning' becomes 'on the second morning'), ch-09 runs Wednesday 31 March (Amadeu at the gate by day, in the kitchen after dark) and Thursday 1 April (Lurdes in the morning, Duarte at three, Clara at dusk), ch-10 is Thursday night, ch-11 runs Friday 2 April into Saturday 3 April before ten, ch-12 is Saturday 3 April and Easter, the village meeting is Saturday 3 April at six, Easter is Sunday 4 April. Today ch-09:191 says 'The thirty-first is Wednesday week', ch-11:3 'grey of Thursday morning' and ch-11:83 'until tomorrow, Friday' cannot follow ch-04 (finding F-continuity-15 was split 1-2 by validators, but the arithmetic is real: ch-04 is Friday 26 March, so Thursday 25 March cannot come after it). Fix every weekday, 'last night', 'the next day', 'third morning' and deadline wording in ch-08, ch-09 and ch-11 to match, keeping ch-09's two days (Clara's 'told me last night' stays) and making every mention of Nogueira's deadline agree (it may stay the thirty-first with Duarte saying so as today, or Nogueira may extend it in ch-08's call to Friday 2 April; pick one and keep ch-03:31, ch-04:159, ch-08:77, ch-09:191 and any ch-11/12 mention consistent). Also: (1) F-continuity-2 / F-seams-1: ch-04:149 Figueira says 'I had your papers ready for tomorrow. Nogueira's office has confirmed the hour.' but ch-03 never schedules a signing; add to ch-03 (in the Faro meeting, before it ends at ch-03:49) one or two lines in which Figueira or Nogueira fixes the signing for the next Saturday at ten at the notary's, the hour to be confirmed by Nogueira's office, so ch-04's 'tomorrow' and 'a week from tomorrow is the third of April' read as that appointment moved. (2) F-continuity-1: ch-03:101 'she thought of the cloth bag hanging on its chair in the kitchen, with the thread drawn tight' while ch-03:3 and :37 have the bag with her in Faro; make the image consistent (the bag at her feet or on her shoulder; no kitchen chair). (3) F-continuity-4: ch-03:163 Clara says 'You walked past it, on Monday' while Lurdes in ch-01:103 speaks of 'Monday' as an earlier day; change Clara's words to 'the day you came'. (4) F-continuity-3: ch-02:109 says the great gate had 'a wheel and a chain and no key' while ch-04:139 says 'a wheel, and a chain, and a lock, and it took two hands and a key'; change ch-04:139 only so it agrees (the lock's key hangs in the gate house or the lock is the one on the chain) without contradicting ch-02. (5) F-continuity-5: ch-04:53 'the same gestures as the day before' but the day before was Faro; change to 'the same gestures as at the first meeting'.

## Inputs
Findings F-continuity-1,2,3,4,5,15 and F-seams-1 in `.sir/runs/review/continuity/20261019-150945/`; manuscript `books/the-salt-ledger/manuscript/ch-03.md`, `ch-04.md`, `ch-08.md`, `ch-09.md`, `ch-11.md`; bible `books/the-salt-ledger/bible/timeline.yaml`; style `author/style.md`.

## Constraints
Write only `books/the-salt-ledger/manuscript/ch-03.md`, `books/the-salt-ledger/manuscript/ch-04.md`, `books/the-salt-ledger/manuscript/ch-08.md`, `books/the-salt-ledger/manuscript/ch-09.md` and `books/the-salt-ledger/manuscript/ch-11.md`. Change only what the findings need, keep each chapter inside its word range, keep every beat of the chapter contracts, add no new named person, place or object, and introduce no new contradiction.

## Plan
_None._

## Acceptance Criteria
- [ ] ch-03 now sets a signing appointment (a named day, ten o'clock, hour to be confirmed by Nogueira's office) that ch-04:149 'ready for tomorrow' and ch-04:159 'a week from tomorrow is the third of April' follow, quoted on the page; a reader can no longer ask when it was fixed.
- [ ] No line in ch-08, ch-09 or ch-11 gives a weekday, 'last night', 'next day', 'third morning' or deadline that disagrees with the anchors in the goal (ch-04 Friday 26 March, funeral Tuesday 30 March, ch-09 Wednesday 31 March to Thursday 1 April, ch-10 Thursday night, ch-11 Friday 2 to Saturday 3 April, meeting Saturday 3 April); quote the final wording of ch-08:3, ch-09:191, ch-09:213, ch-11:3 and ch-11:83.
- [ ] ch-03:101 no longer places the cloth bag in the kitchen; ch-03:163 no longer says 'on Monday'; ch-04:139 no longer contradicts ch-02:109; ch-04:53 no longer says 'the day before'. Quote each.
- [ ] `books/the-salt-ledger/bible/timeline.yaml` records the final calendar (ch-04 Friday 26 March through the meeting on Saturday 3 April and Easter 4 April) and the Faro signing appointment.
- [ ] `node .sir/kits/book/bin/book-check.js` for each changed chapter exits 0.


## Depends on
_None._
SIR_BOOK_EOF
mkdir -p 'work'
cat > 'work/todo.md' <<'SIR_BOOK_EOF'
# Todo

Index of tasks. Each entry links to its contract in `tasks/`. Managed by `/sir:task`; do not renumber.

## Open

- [x] `CH-001` — Chapter 1: The lamp in the window → [CH-001.md](tasks/CH-001.md)
- [x] `CH-002` — Chapter 2: The ledger → [CH-002.md](tasks/CH-002.md)
- [x] `CH-003` — Chapter 3: Mendes → [CH-003.md](tasks/CH-003.md)
- [x] `CH-004` — Chapter 4: The water record → [CH-004.md](tasks/CH-004.md)
- [x] `CH-005` — Chapter 5: What the priest says → [CH-005.md](tasks/CH-005.md)
- [x] `CH-006` — Chapter 6: The gate house → [CH-006.md](tasks/CH-006.md)
- [x] `CH-007` — Chapter 7: Father Aurelio → [CH-007.md](tasks/CH-007.md)
- [x] `CH-008` — Chapter 8: The funeral → [CH-008.md](tasks/CH-008.md)
- [x] `CH-009` — Chapter 9: The keeper and the neighbour → [CH-009.md](tasks/CH-009.md)
- [x] `CH-010` — Chapter 10: The donation box → [CH-010.md](tasks/CH-010.md)
- [x] `CH-011` — Chapter 11: The offer → [CH-011.md](tasks/CH-011.md)
- [ ] `CH-012` — Chapter 12: The meeting → [CH-012.md](tasks/CH-012.md)
- [ ] `CH-013` — Revise: calendar, the Faro signing and the ch-03/04 object slips → [CH-013.md](tasks/CH-013.md)

## Done
SIR_BOOK_EOF
mkdir -p '.sir/runs/review/continuity/20261019-150945'
cat > '.sir/runs/review/continuity/20261019-150945/upheld.jsonl' <<'SIR_BOOK_EOF'
{"id":"F-continuity-1","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"high","confidence":"certain","category":"object-continuity","root_issue":"cloth-bag-in-kitchen-while-in-faro","title":"The cloth bag with the ledger is on its kitchen chair in Alvor while Ines is carrying it that same day","file":"books/the-salt-ledger/manuscript/ch-03.md","line_range":[101,101],"evidence":"she thought of the cloth bag hanging on its chair in the kitchen, with the thread drawn tight.","impact":"ch-03.md:3 'the cloth bag with the ledger in it she carried on her lap' and :37 'In the cloth bag under her chair, she knew, the ledger lay against the chair leg'; nothing says it was left home before the Duarte scene.","fix":"Change line 101 to the bag at her feet/shoulder or add a beat leaving it at home.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-03:3 and :37 put the bag with Ines; :101 puts it on its kitchen chair; nothing reconciles."}}
{"id":"F-continuity-16","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"high","confidence":"certain","category":"retelling-drift","root_issue":"page-text-differs-ch10-ch12","title":"The page read aloud says the opposite of the page found: 'I did not go home' vs 'I went home'","file":"books/the-salt-ledger/manuscript/ch-12.md","line_range":[41,41],"evidence":"I did not go home. The channel was in my pan by ten past seven. The sea did not come over the sill until twenty to nine. I have written the levels beneath.","impact":"ch-10.md:61 gives the page as \"I went home. I did not shut the gate.\" The headers differ too: ch-10.md:57 \"for the book, at the table by the vestry\" vs ch-12.md:41 \"with Father Aurelio's lamp\".","fix":"Make ch-12:41 a verbatim extract of ch-10:57-61, or edit the page once and use it in both places.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-10:61 'I went home' vs ch-12:41 'I did not go home'; headers differ."}}
{"id":"F-continuity-2","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"timeline-slip","root_issue":"signing-date-and-day-arithmetic","title":"Figueira says the papers are ready 'for tomorrow' but no signing was set in ch3; date arithmetic puts ch4 on Friday 26 March","file":"books/the-salt-ledger/manuscript/ch-04.md","line_range":[149,149],"evidence":"I had your papers ready for tomorrow. Nogueira's office has confirmed the hour.","impact":"ch-03.md:49 'I will leave the offer with the doctor.' ends with no date; ch-04.md:157-159 'A week from tomorrow is the third of April' makes ch4 Friday 26 March; bible dates ch11 Thursday 25 March.","fix":"Have ch3 name the signing day or ch4 refer to a deadline; settle the calendar ch4-ch11.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-04:149 'ready for tomorrow' with no signing date set in ch-03:49; ch-04:157-159 date arithmetic."}}
{"id":"F-continuity-6","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"retelling-drift","root_issue":"ines-passed-box-at-funeral-she-missed","title":"Ines recalls passing the donation box 'at the funeral', but she missed Benedita's funeral and has not yet been inside the chapel","file":"books/the-salt-ledger/manuscript/ch-07.md","line_range":[143,143],"evidence":"She had no picture of it. She had passed it at the funeral and not seen it.","impact":"ch-05.md:15 Aurelio: \"I was told you were not at the funeral. That you came after, when the earth was already turned.\" The only funeral she attends is Aurelio's, ch-08, after this scene; ch-08.md:11 is her first look at the pillar.","fix":"Cut the sentence; base her picture on childhood Masses.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-07:143 'passed it at the funeral' vs ch-05:15 and ch-08:11 (missed the funeral; first look at pillar)."}}
{"id":"F-continuity-7","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"possible","category":"object-continuity","root_issue":"claras-green-ribbon-key-in-duartes-hand","title":"Duarte opens the chapel with a green-ribboned key that ch3 identifies as Clara's","file":"books/the-salt-ledger/manuscript/ch-07.md","line_range":[177,177],"evidence":"He put a long black key in the lock. The green ribbon hung from its bow and swung against the studded wood.","impact":"ch-03.md:155 Clara's key: \"an old long one of black iron, with a loop of green ribbon through the bow.\" Duarte has not yet taken Clara's key (ch-07.md:169 he will take the keys \"from the three\").","fix":"Give Duarte's key a different mark, or show him taking Clara's key.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-07:177 ribboned key vs ch-03:155 Clara's key; ch-09:253 Clara still has hers."}}
{"id":"F-continuity-8","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"object-continuity","root_issue":"winch-grease-age-contradiction","title":"Rui says the winch grease is not from this winter, but Ines writes 'Winch greased this winter'","file":"books/the-salt-ledger/manuscript/ch-06.md","line_range":[71,71],"evidence":"\"Not this winter,\" he said. \"Not last year, either. But not twenty-five years ago.\"","impact":"ch-06.md:225 Ines records: \"Winch greased this winter.\"","fix":"Rewrite Rui's line so it agrees with the notebook.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-06:71 'Not this winter' vs ch-06:225 'Winch greased this winter'."}}
{"id":"F-continuity-17","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"certain","category":"timeline-slip","root_issue":"page-header-sunday-vs-monday","title":"Page 'written Sunday night' narrates Monday events and its own tearing-out","file":"books/the-salt-ledger/manuscript/ch-10.md","line_range":[57,57],"evidence":"*Saturday 9 November 1974. Written Sunday night in the chapel, for the book, at the table by the vestry","impact":"ch-10.md:71 \"*Monday Duarte Mendes came to my door in his good coat and did not come in.\" and ch-10.md:73 \"*I tore it out that night.\"","fix":"Header 'Written over three nights', or move the Monday paragraph to a dated addendum.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-10:57 'Written Sunday night' vs :71 'Monday' and :73 'I tore it out that night'."}}
{"id":"F-continuity-18","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"certain","category":"object-continuity","root_issue":"clara-key-taken-or-not","title":"Narration says Duarte took all three keys, including Clara's, but Clara still holds hers","file":"books/the-salt-ledger/manuscript/ch-10.md","line_range":[31,31],"evidence":"He had taken every one of them that same morning the priest died, all within two hours, to make sure the sealed box stayed shut.","impact":"ch-09.md:223 Clara: \"He has not asked for it yet.\"; ch-10.md:129 \"You came in with my key\".","fix":"Say he took two keys and Clara's is the one he has not yet asked for.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-10:31 'every one of them' vs ch-09:219-223 Clara has not been asked."}}
{"id":"F-continuity-19","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"location-jump","root_issue":"clara-in-locked-chapel","title":"Clara sits in the locked chapel on the front bench, unseen by Ines's torch, though her key is in Ines's coat","file":"books/the-salt-ledger/manuscript/ch-10.md","line_range":[125,129],"evidence":"Someone was sitting on the front bench.","impact":"ch-10.md:19 \"She went in and shut the door behind her, and stood with her back against it.\" with Clara's key in Ines's coat (ch-10.md:13); ch-10.md:129 \"You came in with my key\"; ch-10.md:173 \"I will lock behind you with the other.\"","fix":"Show how Clara got in (second way in) or have Ines notice her earlier.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-10:19/25 Ines alone in locked chapel; :125 Clara on front bench unexplained."}}
{"id":"F-continuity-20","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"certain","category":"retelling-drift","root_issue":"man-with-a-key-night-vs-day","title":"Clara places Ines's 'a man with a key' at night; it was said at the pan in the afternoon","file":"books/the-salt-ledger/manuscript/ch-09.md","line_range":[233,233],"evidence":"until the night you said, A man with a key.","impact":"ch-06.md:211 \"I think it was done by a man with a key.\" was said at the pan on Sunday afternoon.","fix":"Change 'the night' to 'the afternoon'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-09:233 'the night you said' vs ch-06:211 afternoon at the pan; ch-11:111 'in the sun'."}}
{"id":"F-continuity-21","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"retelling-drift","root_issue":"lamp-state-lurdes","title":"Lurdes says Benedita's lamp was filled, trimmed and ready on the day she died, but she filled it herself","file":"books/the-salt-ledger/manuscript/ch-11.md","line_range":[173,173],"evidence":"and the lamp filled and trimmed, the matches set by, all ready for dusk.","impact":"ch-09.md:147 Lurdes: \"I could not let it be dark. I filled the bowl.\"","fix":"Align ch-11 with ch-09.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-11:173 lamp filled and trimmed vs ch-09:147 Lurdes filled the bowl."}}
{"id":"F-continuity-22","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"certain","category":"retelling-drift","root_issue":"lurdes-curtain","title":"Lurdes's window has a curtain in ch5 and none in ch9 and ch12","file":"books/the-salt-ledger/manuscript/ch-09.md","line_range":[127,127],"evidence":"in twenty-five years neither of us once drew a curtain.","impact":"ch-05.md:191 \"A light burned behind the curtain of Lurdes's house\"; ch-12.md:77 \"We never drew a curtain.\"","fix":"Change ch-05.md:191 to 'behind the glass'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"2/3","proof":"ch-05:191 curtain vs ch-09:127 and ch-12:77."}}
{"id":"F-continuity-23","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"timeline-slip","root_issue":"three-weeks-chain-cut","title":"Clara's 'three weeks before they buried Benedita' conflicts with 'three weeks ago, the night before' elsewhere","file":"books/the-salt-ledger/manuscript/ch-12.md","line_range":[85,85],"evidence":"Three weeks before they buried Benedita,","impact":"ch-11.md:117 \"three weeks ago, the night before they buried your grandmother\"; ch-10.md:177 \"Three weeks ago, in the days before Benedita was buried\"; ch-01.md:121 \"There was a Mass on Wednesday week.\"","fix":"Make ch-12:85 'The night before they buried Benedita,' and reconcile 'three weeks ago' with the funeral date.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-12:85 'three weeks before' vs ch-11:117 'the night before they buried'."}}
{"id":"F-continuity-24","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"object-continuity","root_issue":"hasp-bright-cut","title":"The 1974 hasp is described as freshly bright where cut","file":"books/the-salt-ledger/manuscript/ch-10.md","line_range":[65,65],"evidence":"The cut end was bright where the chain had been severed","impact":"ch-06.md:85 \"The iron at the cut was bright\" is the new chain cut; a 1974 hasp cut would be dull.","fix":"Distinguish the hasp (dark) from the chain (bright).","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-10:65 bright cut on a 1974 hasp vs ch-06:85 bright = new chain cut."}}
{"id":"F-seams-1","profile":"continuity","specialist":"seams","source":"llm","hit_count":1,"severity":"medium","confidence":"likely","category":"seam-gap","root_issue":"signing-appointment-never-set","title":"Ch 4 refers to a signing 'tomorrow' that ch 3 never scheduled","file":"books/the-salt-ledger/manuscript/ch-04.md","line_range":[149,149],"evidence":"\"Senhora Faria. I had your papers ready for tomorrow. Nogueira's office has confirmed the hour.\"","impact":"ch-03.md:31 sets only a deadline: \"If you sign by the end of March, it is done, and you are on the bus home before Easter.\" No appointment is set.","fix":"Name the signing date in ch 3 or refer to a deadline in ch 4.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"3/3","proof":"ch-04:149 'ready for tomorrow' vs ch-03 deadline only."}}
{"id":"F-continuity-3","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"likely","category":"retelling-drift","root_issue":"gate-has-key-or-not","title":"The great gate has 'no key' in ch2 but 'took two hands and a key' in ch4","file":"books/the-salt-ledger/manuscript/ch-04.md","line_range":[139,139],"evidence":"It was a wheel, and a chain, and a lock, and it took two hands and a key.","impact":"ch-02.md:109: 'There was the great gate, which had a wheel and a chain and no key.'","fix":"Align the two descriptions.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-02:109 'no key' vs ch-04:139 'a lock, and ... a key'."}}
{"id":"F-continuity-4","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"possible","category":"timeline-slip","root_issue":"monday-walk-past-plaque","title":"Clara dates Ines's walk past the plaque to 'Monday' but arrival-day weekday conflicts with Lurdes","file":"books/the-salt-ledger/manuscript/ch-03.md","line_range":[163,163],"evidence":"You walked past it, on Monday. Dona Lurdes told me.","impact":"ch-01.md:103 Lurdes says she opened the windows 'on Monday', which makes arrival day later than Monday.","fix":"Change to 'the day you came'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-03:163 'on Monday' vs ch-01:103 Lurdes 'I opened the windows on Monday'."}}
{"id":"F-continuity-5","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"possible","category":"retelling-drift","root_issue":"rui-flask-day-before","title":"Ines watches Rui's hands 'the same gestures as the day before' but spent the day before in Faro","file":"books/the-salt-ledger/manuscript/ch-04.md","line_range":[53,53],"evidence":"she watched his hands do it, the same gestures as the day before, as easy as breathing.","impact":"ch-03 has Ines in Faro Thursday with no Rui scene; last Rui scene is ch-02.","fix":"Change to 'as at the first meeting'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-04:53 'the same gestures as the day before' but the day before was Faro."}}
{"id":"F-continuity-9","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"likely","category":"timeline-slip","root_issue":"gate-weeds-two-days-before","title":"Ines saw the gate house weeds the day before ch6, not 'two days before'","file":"books/the-salt-ledger/manuscript/ch-06.md","line_range":[35,35],"evidence":"The weeds she had seen two days before were taller than she had thought.","impact":"Her only earlier visit is ch5 afternoon (ch-05.md:93); ch6 opens next first light.","fix":"'the day before'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-06:35 'two days before' vs only earlier look ch-05:93 one day back."}}
{"id":"F-continuity-10","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"likely","category":"timeline-slip","root_issue":"key-carried-two-days","title":"Rui says Ines has carried the key 'two days', but she has had it since Day 2, days earlier","file":"books/the-salt-ledger/manuscript/ch-06.md","line_range":[21,21],"evidence":"\"I know. You have carried it two days like a hot coal.\"","impact":"ch-02.md:164 Rui already saw the key on Day 2; ch3-ch5 follow.","fix":"'since the first morning'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-06:21 'two days' vs key found ch-02:101, seen ch-02:164; days earlier."}}
{"id":"F-continuity-11","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"likely","category":"timeline-slip","root_issue":"winch-unused-thirty-years","title":"Rui says no one has used the winch in thirty years, in the same scene where he dates the cut to a few weeks ago","file":"books/the-salt-ledger/manuscript/ch-06.md","line_range":[101,101],"evidence":"\"No one,\" Rui said. \"No one has come to the winch in thirty years.\"","impact":"ch-06.md:93: \"The lock is old. The cut is a few weeks.\" The flood was 25 years ago.","fix":"'Not in twenty-five years' framed as what he believed.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-06:101 'thirty years' vs ch-06:93 'cut is a few weeks' and 25 years."}}
{"id":"F-continuity-12","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"possible","category":"object-continuity","root_issue":"chain-cut-geometry","title":"The chain cut is described as 'near side' of the lock and also with cut ends 'on either side' of it","file":"books/the-salt-ledger/manuscript/ch-06.md","line_range":[85,85],"evidence":"It had been cut on the near side of the lock, where the lock held the two links.","impact":"Same line: \"The lock itself still hung on the chain, closed, with the cut ends on either side of it.\" One cut on the near side leaves both ends on one side.","fix":"Make geometry consistent (cut on the gate side, lock closed over drum-side links).","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-06:85 near side vs cut ends on either side."}}
{"id":"F-continuity-13","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"likely","category":"retelling-drift","root_issue":"mud-line-note-day-after","title":"Ines recalls the mud-line entry as written 'the day after', but the entry is the Monday","file":"books/the-salt-ledger/manuscript/ch-06.md","line_range":[177,177],"evidence":"Her grandmother had written that in pencil, pressing, the day after.","impact":"ch-04.md:91: \"It was a Monday and it was written small, squeezed into the width of the line\" (11 Nov); flood was Sat 9 Nov.","fix":"'two days after' / 'on the Monday'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-06:177 'the day after' vs ch-04:91 Monday entry."}}
{"id":"F-continuity-14","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"possible","category":"retelling-drift","root_issue":"nogueira-books-question-place","title":"Narration places Nogueira's books question in the notary's waiting room, but in ch3 Ines asked in the office","file":"books/the-salt-ledger/manuscript/ch-08.md","line_range":[83,83],"evidence":"who had asked a plain question in a notary's waiting room, been told no, and not thought of it since","impact":"ch-03.md:39: \"\"Will you want the books?\" she said. \"The pan's books.\"\" asked inside the meeting.","fix":"'in a notary's office', and make Ines the asker.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-08:83 waiting room vs ch-03:39 office, Ines asked."}}
{"id":"F-continuity-25","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"certain","category":"retelling-drift","root_issue":"coin-sums","title":"Ledger coin sums differ from ch2","file":"books/the-salt-ledger/manuscript/ch-10.md","line_range":[7,7],"evidence":"Twenty-five escudos. Twenty. Thirty on a feast day.","impact":"ch-02.md:39 \"In the early years it was five escudos; then ten; then twenty-five.\"","fix":"Use 5, 10 and 25 only, or add 20 and 30 to ch-02.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-10:7 20/25/30 vs ch-02:39 5/10/25."}}
{"id":"F-continuity-26","profile":"continuity","specialist":"continuity","source":"llm","hit_count":1,"severity":"low","confidence":"likely","category":"retelling-drift","root_issue":"mouth-mother-vs-benedita","title":"Ines's mouth is her mother's in ch11 but Benedita's in ch7","file":"books/the-salt-ledger/manuscript/ch-11.md","line_range":[143,143],"evidence":"She had her mother's mouth around the *r*.","impact":"ch-07.md:93 Aurelio: \"You have her mouth. Your mother had her father's.\"","fix":"Change ch-11 to 'her grandmother's mouth'.","pass":1,"also_reported_by":[],"validator":{"upheld":true,"votes":"1/1","proof":"ch-11:143 mother's mouth vs ch-07:93 'You have her mouth'."}}
SIR_BOOK_EOF
node .sir/kits/book/bin/book.js use the-salt-ledger >/dev/null
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm "the salt ledger: final gate round 1, revision CH-013 open"
