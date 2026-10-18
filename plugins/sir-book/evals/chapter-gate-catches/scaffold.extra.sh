# The fixture's chapter 2, with two seeded continuity errors.
mkdir -p manuscript
cat > books/lantern-keeper/manuscript/ch-02.md <<'MD'
# Chapter 2 — The key

In the morning there was no smoke from Petra's chimney.

Mara noticed it the way she would have noticed a missing tooth. She stood at the window with the kettle in her hand, and then she put the kettle down and went out without her coat.

Petra's door was on the latch. Inside, the fire had gone to ash and the room was cold. Petra sat in her chair by the hearth with her shawl over her knees and her hands folded on it. Her eyes were closed. Mara knelt and touched her wrist, and knew before she touched it.

She did not cry. She sat on the floor beside the chair for a long time, holding the cold hand, until a van came down the cliff road and Tobin Hale got out of it with a crate of milk for the shop.

He saw her face and came in without asking. He was a big, quiet man with red hair going grey at the edges, and he had pulled boats with her father for twenty years. He looked at Petra and took off his cap.

"I'll fetch the doctor," he said. "Then we'll take her down to the chapel. She wanted the chapel."

They carried her down together that afternoon, Tobin at the head and Mara and two of the fishermen at the sides. The wind came off the sea and flattened the grass on the hill. Mara's blue eyes watered in it. Tobin stood beside her with his cap in his fist and said nothing at all, which was what she needed.

Afterwards he walked her back up the path. At the gate she looked out at the rock and thought of Ennis Croft at the bollard with a knife, sawing at the cable in the dark while her father slept. She said nothing to Tobin about it.

She went inside and took the envelope out from under the saucer and opened it before she could think about it.

The key fell into her palm. It was brass, old and dark, the bow worn smooth by a thumb. There was a single sheet of paper folded around it. LAMP ROOM. UNDER THE BOARDS. FORGIVE ME.

The lamp room was not on the rock. Her father had always called the little room at the back of the cottage the lamp room, because that was where he kept the spare wicks and the oil and the polishing cloths. It came back to her with the smell of paraffin as she opened the door.

The boards by the far wall were newer than the rest. One of them lifted when she pressed its end with her heel. Underneath sat a tin box the size of a family Bible, painted green, the harbour crest stamped on its lid. It was locked.

The key turned as if it had been oiled yesterday. Inside lay a single book, bound in black oilcloth, its corners soft with handling. His logbook. She did not open it. Not yet. She sat on the floor with the book in her lap, and listened to the wind working at the roof, and thought of Petra in her chair, waiting.
MD
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm "first draft of chapter 2"
