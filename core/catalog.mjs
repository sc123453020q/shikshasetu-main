export const competencies = [
  {
    id:'READ-WORD',domain:'Literacy',title:'Word recognition',titleBn:'শব্দ চেনা',
    probes:['Read the word জল.','Read the word কলা.','Read the word মাটি.'],
    probesBn:['জল শব্দটি পড়ো।','কলা শব্দটি পড়ো।','মাটি শব্দটি পড়ো।'],
    reassessProbes:['Read the word ফুল.','Read the word মালা.','Read the word পাখি.'],
    reassessProbesBn:['ফুল শব্দটি পড়ো।','মালা শব্দটি পড়ো।','পাখি শব্দটি পড়ো।'],
    probesEnglish:['Read the word sun.','Read the word mango.','Read the word river.'],
    reassessProbesEnglish:['Read the word bag.','Read the word lemon.','Read the word garden.']
  },
  {
    id:'READ-TEXT',domain:'Literacy',title:'Reading for meaning',titleBn:'পড়ে অর্থ বোঝা',
    probes:['Read: রিনা বাগানে গেল। সে একটি লাল ফুল দেখল।','Where did Rina go?','What colour was the flower?'],
    probesBn:['পড়ো: রিনা বাগানে গেল। সে একটি লাল ফুল দেখল।','রিনা কোথায় গেল?','ফুলটি কী রঙের ছিল?'],
    reassessProbes:['Read: রবি পুকুরে গেল। সে একটি সাদা হাঁস দেখল।','Where did Rabi go?','What colour was the duck?'],
    reassessProbesBn:['পড়ো: রবি পুকুরে গেল। সে একটি সাদা হাঁস দেখল।','রবি কোথায় গেল?','হাঁসটি কী রঙের ছিল?'],
    probesEnglish:['Read: Rina went to the garden. She saw a red flower.','Where did Rina go?','What colour was the flower?'],
    reassessProbesEnglish:['Read: Rabi went to the pond. He saw a white duck.','Where did Rabi go?','What colour was the duck?']
  },
  {
    id:'NUM-PLACE',domain:'Numeracy',title:'Place value',titleBn:'স্থানীয় মান',
    probes:['Make 24 using tens and ones.','How many tens are in 36?','What is the value of 5 in 52?'],
    probesBn:['দশক ও একক দিয়ে ২৪ বানাও।','৩৬-এ কয়টি দশক?','৫২-তে ৫-এর স্থানীয় মান কত?'],
    reassessProbes:['Make 32 using tens and ones.','How many tens are in 47?','What is the value of 6 in 61?'],
    reassessProbesBn:['দশক ও একক দিয়ে ৩২ বানাও।','৪৭-এ কয়টি দশক?','৬১-তে ৬-এর স্থানীয় মান কত?']
  },
  {
    id:'NUM-SUB',domain:'Numeracy',title:'Two-digit subtraction',titleBn:'দুই অঙ্কের বিয়োগ',
    probes:['Use counters to solve 24 − 12.','Solve 35 − 14.','You have 28 seeds and plant 15. How many remain?'],
    probesBn:['কাঠি দিয়ে ২৪ − ১২ করো।','৩৫ − ১৪ করো।','২৮টি বীজের মধ্যে ১৫টি লাগালে কটি থাকবে?'],
    reassessProbes:['Use counters to solve 36 − 13.','Solve 47 − 25.','You have 39 seeds and plant 16. How many remain?'],
    reassessProbesBn:['কাঠি দিয়ে ৩৬ − ১৩ করো।','৪৭ − ২৫ করো।','৩৯টি বীজের মধ্যে ১৬টি লাগালে কটি থাকবে?']
  }
];
for (const c of competencies) {
  c.probesEnglish ??= c.probes;
  c.reassessProbesEnglish ??= c.reassessProbes;
}

const cards = [
  ['Letter tile word ladder','বর্ণ দিয়ে শব্দের সিঁড়ি',12,'Paper letter tiles and chalk','কাগজের বর্ণ ও চক',
    ['Read three familiar word cards together.','Build each word with tiles. Change one tile and sound out the new word.','Shuffle the cards. Ask each learner to read one independently.'],
    ['তিনটি পরিচিত শব্দ একসঙ্গে পড়ুন।','বর্ণ সাজিয়ে শব্দ বানান। একটি বর্ণ বদলে নতুন শব্দ পড়ুন।','কার্ড মিশিয়ে প্রত্যেককে একটি করে পড়তে বলুন।']],
  ['Word-and-picture pairs','শব্দ ও ছবির জোড়া',10,'Six hand-drawn cards and labels','ছয়টি ছবির কার্ড ও নামের চিরকুট',
    ['Spread picture cards on the mat.','Read one label and match it to a picture. Invite partners to take turns.','Hide the pictures and read three labels again.'],
    ['মাদুরে ছবিগুলো সাজান।','শব্দ পড়ে ছবির সঙ্গে মেলান। জোড়ায় পালা করে খেলুন।','ছবি ঢেকে তিনটি শব্দ আবার পড়ুন।']],
  ['Story strip detectives','গল্পের সূত্র খুঁজি',15,'Three sentence strips and a pencil','তিনটি বাক্যের ফালি ও পেনসিল',
    ['Read a three-sentence story together.','Mix the strips. Ask the group to put events in order.','Ask who, where and why. Point to the words that helped.'],
    ['তিন বাক্যের গল্প একসঙ্গে পড়ুন।','বাক্যের ফালি মিশিয়ে ঘটনার ক্রম সাজাতে বলুন।','কে, কোথায় এবং কেন জিজ্ঞাসা করুন। উত্তরের সূত্র দেখাতে বলুন।']],
  ['Read, cover, retell','পড়ি, ঢাকি, বলি',12,'Short passage and a sheet of paper','ছোট অনুচ্ছেদ ও কাগজ',
    ['Read a short paragraph with a partner.','Cover it. Each partner retells one detail from memory.','Uncover the paragraph and find the matching sentence.'],
    ['সঙ্গীর সঙ্গে ছোট অনুচ্ছেদ পড়ুন।','ঢেকে দিয়ে মনে থাকা একটি কথা বলতে বলুন।','অনুচ্ছেদ খুলে মিল থাকা বাক্য খুঁজুন।']],
  ['Bundles of ten','দশের আঁটি',15,'Sticks and string','কাঠি ও সুতো',
    ['Make bundles of ten sticks and keep loose sticks aside.','Call a two-digit number. Build it with bundles and singles.','Swap roles and explain what each digit represents.'],
    ['দশটি করে কাঠির আঁটি বানান।','দুই অঙ্কের সংখ্যা বলে আঁটি ও আলাদা কাঠি দিয়ে সাজান।','পালা বদলে অঙ্কগুলির মান বোঝাতে বলুন।']],
  ['Place-value pockets','দশক ও এককের পকেট',10,'Two paper envelopes and number slips','দুটি খাম ও সংখ্যার চিরকুট',
    ['Mark two pockets tens and ones.','Pick a number slip and place counters in the matching pockets.','Exchange a ten for ten ones. Explain why the total stays the same.'],
    ['দুটি খামে দশক ও একক লিখুন।','চিরকুট তুলে খামে ঠিক পরিমাণ ঘুঁটি রাখুন।','এক দশককে দশ এককে বদলে মোট একই কেন থাকে আলোচনা করুন।']],
  ['Take-away seed shop','বীজের দোকানে বিয়োগ',15,'Seeds, two bowls and number cards','বীজ, দুটি বাটি ও সংখ্যার কার্ড',
    ['Build a two-digit stock of seeds using tens and ones.','Read an order card and move the requested seeds to the second bowl.','Count the remainder and write the subtraction sentence.'],
    ['দশক ও একক সাজিয়ে বীজের মজুত বানান।','কার্ড পড়ে চাওয়া বীজ দ্বিতীয় বাটিতে সরান।','অবশিষ্ট গুনে বিয়োগটি লিখুন।']],
  ['Backwards on the number line','সংখ্যারেখায় পিছিয়ে যাই',12,'Chalk number line and a pebble','চকের সংখ্যারেখা ও নুড়ি',
    ['Mark tens on a floor number line.','Begin at a two-digit number. Jump back by tens, then ones.','Ask a partner to describe the jumps and record the difference.'],
    ['মেঝের সংখ্যারেখায় দশ করে চিহ্ন দিন।','দুই অঙ্কের সংখ্যা থেকে প্রথমে দশক পরে একক পিছিয়ে যান।','সঙ্গীকে ধাপগুলি বলতে ও বিয়োগফল লিখতে বলুন।']]
];
export const activities = cards.map(([title,titleBn,minutes,materials,materialsBn,steps,stepsBn],index) => ({
  id:'a0'+(index+1), competency:competencies[Math.floor(index/2)].id, title,titleBn,minutes,
  materials,materialsBn,steps,stepsBn,source:'Synthetic pilot catalogue'
}));
