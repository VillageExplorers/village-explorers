/*
  Content for the exploratory homepage (preview). Sample content written to
  show how each experience works; Bianca and Alex replace or approve it before
  launch. Nothing here is about a real child or family.
*/

export type Age = "2-3" | "4-5" | "6";
export type Interest = "nature" | "build" | "art" | "move" | "story";
export type Way = "mover" | "watcher" | "talker" | "maker";

export const ages: { id: Age; label: string; phrase: string }[] = [
  { id: "2-3", label: "Ages 2–3", phrase: "aged 2–3" },
  { id: "4-5", label: "Ages 4–5", phrase: "aged 4–5" },
  { id: "6", label: "Age 6", phrase: "aged 6" },
];

export const interests: { id: Interest; label: string }[] = [
  { id: "nature", label: "Leaves and nature" },
  { id: "build", label: "Building" },
  { id: "art", label: "Colour and art" },
  { id: "move", label: "Music and movement" },
  { id: "story", label: "Stories" },
];

export const times = [10, 20, 30] as const;
export type Minutes = (typeof times)[number];

export const ways: { id: Way; title: string; hint: string }[] = [
  { id: "mover", title: "Active explorer", hint: "learns by moving" },
  { id: "watcher", title: "Thoughtful observer", hint: "watches first" },
  { id: "talker", title: "Growing communicator", hint: "talks it through" },
  { id: "maker", title: "Creative maker", hint: "learns with their hands" },
];

export type ExplorerActivity = {
  title: string;
  theme: string;
  objective: Record<Age, string>;
  materials: string[];
  /** Three core steps, then one more at 20 minutes and one more at 30. */
  steps: [string, string, string, string, string];
  ways: Record<Way, string>;
  ask: string;
};

export const explorerActivities: Record<Interest, ExplorerActivity> = {
  nature: {
    title: "Leaf Rubbing Treasure Map",
    theme: "Outdoor",
    objective: {
      "2-3": "Notice and name shapes: big, small, pointy, round.",
      "4-5": "Look closely, count and compare the lines on each leaf.",
      "6": "Plan a map in order and record what you find at each stop.",
    },
    materials: ["Three or more leaves", "Crayons with the paper peeled off", "One sheet of plain paper", "A flat surface"],
    steps: [
      "Collect a few different leaves together on a short walk.",
      "Tape the leaves under the paper so they don't slide.",
      "Rub the side of a crayon over the paper and watch each leaf appear.",
      "Draw a winding path between the leaves to turn them into treasure-map stops.",
      "Count the lines on each leaf and write or draw the number beside it.",
    ],
    ways: {
      mover: "Make it a hunt: race to find a leaf that's bigger, then smaller, than the last one.",
      watcher: "Let them choose the leaves and watch the grown-up rub the first one. Sorting is half the learning.",
      talker: "Name each shape together and make up who lives at every stop on the map.",
      maker: "Use two crayon colours and design the map's path before rubbing.",
    },
    ask: "Which leaf has the most lines?",
  },
  build: {
    title: "Tallest Tower Challenge",
    theme: "Building",
    objective: {
      "2-3": "Stack, balance and find out what makes things fall.",
      "4-5": "Guess, then test: is a wide base or a narrow one steadier?",
      "6": "Plan a tower and measure it in hands or string.",
    },
    materials: ["Blocks, plastic cups or empty boxes", "A small toy figure", "A piece of string"],
    steps: [
      "Build a tower as tall as your toy.",
      "Guess: wide base or narrow base? Build one of each.",
      "Blow gently on both. Which one stands?",
      "Measure each tower with hands or string.",
      "Build a tower for the toy to live in, with a door.",
    ],
    ways: {
      mover: "Run a relay: fetch one block at a time from across the room.",
      watcher: "Be the engineer who says where each block goes while the grown-up builds.",
      talker: "Commentate like a sports announcer: \"And the tower wobbles…\"",
      maker: "Draw the tower plan first, then build it to match.",
    },
    ask: "Why do you think that tower stayed up?",
  },
  art: {
    title: "Kitchen Colour Mixing",
    theme: "Art",
    objective: {
      "2-3": "Name colours and watch one change into another.",
      "4-5": "Predict what two colours make, then check.",
      "6": "Make a light-to-dark strip and put the shades in order.",
    },
    materials: ["Three cups of water", "Food colouring or watercolours: red, yellow, blue", "A spoon and paper"],
    steps: [
      "Colour three cups: red, yellow and blue.",
      "Guess what two will make, then mix them with a spoon.",
      "Give your new colour a silly name.",
      "Add water drop by drop to make it lighter and lighter.",
      "Paint a picture using only colours you made.",
    ],
    ways: {
      mover: "Colour hunt: run and find something in the house that matches each new colour.",
      watcher: "Watch one drop spread in still water. Slow watching counts.",
      talker: "Describe each new colour: \"It looks like…\"",
      maker: "Paint with the colours straight away, fingers allowed.",
    },
    ask: "What colour would you mix for a dragon?",
  },
  move: {
    title: "Animal Parade Band",
    theme: "Music",
    objective: {
      "2-3": "Copy a beat and move big.",
      "4-5": "Match movement to sound: fast and slow, loud and quiet.",
      "6": "Make up a beat pattern and repeat it.",
    },
    materials: ["A plastic bottle with a little dry rice, lid taped", "Two wooden spoons and a pot", "Space to march"],
    steps: [
      "Make a shaker from the bottle and rice.",
      "Grown-up plays slowly: walk like an elephant. Fast: hop like a rabbit.",
      "Swap: the child plays and the grown-up moves.",
      "Make a three-beat pattern, clap-clap-stomp, and repeat it.",
      "Parade through every room in the house.",
    ],
    ways: {
      mover: "Lead the parade and choose the animal for each room.",
      watcher: "Be the conductor with a spoon baton who signals stop and go.",
      talker: "Call out each animal and its sound before every beat.",
      maker: "Decorate the shaker before the parade starts.",
    },
    ask: "Which animal was the hardest to be?",
  },
  story: {
    title: "Story Stones",
    theme: "Stories",
    objective: {
      "2-3": "Name pictures and build new words.",
      "4-5": "Tell a story with a beginning, a middle and an end.",
      "6": "Tell a story with a problem and a fix.",
    },
    materials: ["Five smooth stones or bottle caps", "Markers or stickers", "A bag or sock"],
    steps: [
      "Draw a simple picture on each stone: sun, house, cat, tree, boat.",
      "Pull one stone from the bag and begin: \"Once upon a time…\"",
      "Pull another stone and add it to the story.",
      "Lay the stones in order and tell it again.",
      "Draw the story in a folded paper book.",
    ],
    ways: {
      mover: "Hide the stones around the room. Each one found adds a part of the story.",
      watcher: "The grown-up tells the story and the child chooses the next stone.",
      talker: "The child tells it, and the grown-up only asks \"And then?\"",
      maker: "Paint new stones for next time.",
    },
    ask: "What should happen to the cat next?",
  },
};

/* ---------- A week in the village ---------- */
export type WeekDay = {
  short: string;
  day: string;
  title: string;
  minutes: number;
  goal: string;
  materials: string[];
  who: string;
  ask: string;
  note: string;
};

export const sampleWeek = {
  theme: "Rain and Puddles",
  days: [
    { short: "Mon", day: "Monday", title: "Puddle Paths", minutes: 15, goal: "Measure and compare: big and small, deep and shallow.", materials: ["Rain boots", "A stick for measuring", "Chalk"], who: "Parent, after pickup", ask: "Which puddle was the deepest?", note: "Dry day? Pour a cup of water on the pavement and make your own puddle." },
    { short: "Tue", day: "Tuesday", title: "Rain Sounds Band", minutes: 10, goal: "Listening: loud and quiet, fast and slow.", materials: ["Pots and wooden spoons", "A bottle with dry rice"], who: "Grandpa", ask: "What sound is a big storm?", note: "Grandpa sees the same plan and caregiver note in his own login." },
    { short: "Wed", day: "Wednesday", title: "Cloud in a Jar", minutes: 20, goal: "Cause and effect: watch the cloud fill up until it rains.", materials: ["A clear jar of water", "Shaving foam", "Food colouring and a spoon"], who: "Nanny", ask: "When did the cloud start to rain?", note: "The nanny marks it done and adds a quick note. You see it that evening." },
    { short: "Thu", day: "Thursday", title: "Around the Table: Rainy day remix", minutes: 5, goal: "Conversation and imagination at dinner.", materials: ["Just the people at the table"], who: "Everyone at dinner", ask: "If it rained something other than water, what should it rain?", note: "Little ones can join: make a rain sound with your fingers on the table." },
    { short: "Fri", day: "Friday", title: "Puddle Jump Counting", minutes: 15, goal: "Counting and big movement.", materials: ["Chalk", "One die"], who: "Parent", ask: "How many jumps to the end?", note: "From this week's printable packet: the Puddle Measuring sheet." },
  ] satisfies WeekDay[],
  summary: [
    { value: "4 + 1", label: "activities and a dinner card" },
    { value: "≈ 65 min", label: "for the whole week" },
    { value: "3", label: "caregivers on one plan" },
  ],
};

export const weekMoods = [
  { id: "sunny", label: "A sunny week", next: "Lovely. Next week keeps the theme going and adds a little challenge." },
  { id: "mixed", label: "A mixed week", next: "Thanks. Next week keeps what worked and swaps out what didn't." },
  { id: "cloudy", label: "A cloudy week", next: "That happens. Next week is lighter: shorter activities at calmer times of day." },
] as const;

/* ---------- Around the Table: the portal's sample cards, word for word (db/seed/fictional.sql) ---------- */
export type TableCard = { kind: "topic" | "game"; theme: string; title: string; prompt: string; toddler: string; steps: string[] };

export const tableCards: TableCard[] = [
  { kind: "topic", theme: "Everyday", title: "Wish we'd seen it", prompt: "What's one thing from today you wish we'd been there to see?", toddler: "Point to something from your day, or act it out.", steps: [] },
  { kind: "topic", theme: "Weather", title: "Rainy day remix", prompt: "If it rained something other than water, what should it rain?", toddler: "Make a rain sound with your fingers on the table.", steps: [] },
  { kind: "topic", theme: "Food", title: "Best bite", prompt: "Which bite on your plate would you save for last, and why?", toddler: "Hold up the food you like best.", steps: [] },
  { kind: "topic", theme: "Family", title: "Family story", prompt: "Grown-ups: tell one true thing you liked to do when you were little.", toddler: "Show how big you were when you were a baby.", steps: [] },
  { kind: "topic", theme: "Silly", title: "Silly swap", prompt: "If a toy could talk at dinner, what would it ask for?", toddler: "Make the toy's sound.", steps: [] },
  { kind: "game", theme: "Everyday", title: "I spy at the table", prompt: "I spy something on the table that is... (a colour or a shape).", toddler: "Point to anything that colour.", steps: ["One person picks something they can see", "They say its colour or shape", "Everyone guesses in turn"] },
  { kind: "game", theme: "Silly", title: "Pass the sound", prompt: "Make a sound and pass it around the table.", toddler: "Copy the first sound only.", steps: ["Someone makes a sound", "The next person copies it and adds a new one", "See how long the chain gets"] },
  { kind: "game", theme: "Food", title: "Two truths and a carrot", prompt: "Say two true things about your day and one silly thing. Can everyone find the silly one?", toddler: "Nod or shake your head: is it true?", steps: ["Take turns", "The silly one has to be about food"] },
];

/* ---------- Growing together ---------- */
// Check-in answers match PARTICIPATION in lib/lesson.ts.
/** The same three steps as "How it works" (steps in content/site.ts), told through Juniper's week. */
export const cycleSteps = [
  { name: "Tell us", body: "Juniper is four, loves pouring and puddles, and her week is shared between two homes, a nanny and a grandparent." },
  { name: "We plan", body: "Bianca and Alex plan a Rain and Puddles week. On Wednesday the nanny and Juniper make Cloud in a Jar: twenty minutes, a jar, some foam and colour." },
  { name: "Explore & share", body: "Anyone on the plan checks in from their phone. One tap, and a note if they like. Next week changes with it." },
];

export const adaptations: Record<string, { title: string; body: string; why: string }> = {
  dove_in: { title: "Rain Gauge Week", body: "Same theme, one step deeper: put a cup outside and measure real rain for three days.", why: "It keeps the momentum and adds a small challenge." },
  joined_some: { title: "Rain in a Cup", body: "Eight minutes instead of twenty, with the \"rain\" arriving in the first minute.", why: "A quicker payoff for a shorter attention span this week." },
  watched: { title: "Weather Reporter", body: "The grown-up does the experiment and your child is the reporter who calls out what happens.", why: "Watching is learning, so the plan gives them a watcher's job." },
  not_today: { title: "Cloud Dough", body: "The theme stays, moved to a calmer time of day, as a squishy sensory version.", why: "No catch-up homework. Next week starts fresh." },
};

export const checkInNotes = [
  { id: "", label: "No note", extra: "" },
  { id: "talk", label: "Kept talking about clouds", extra: " Plus a cloud picture book idea for bedtime." },
  { id: "mess", label: "Didn't like messy hands", extra: " Adjusted: a sealed zip-bag version, so hands stay clean." },
  { id: "grip", label: "Found the spoon hard to hold", extra: " Adjusted: a squeeze bottle with a chunky grip. This is the kind of change Alex makes so more children can join in." },
];

/* ---------- Inside your village: caregiver permissions (labels from PERMISSIONS in lib/lesson.ts) ---------- */
export const previewPermissions: [string, boolean][] = [
  ["See weekly plans and activities", true],
  ["Mark activities done and share observations", true],
  ["See photos", true],
  ["Add photos", false],
  ["See support needs in full", false],
  ["Message the Village Explorers team", true],
];

/* ---------- The woodland trail: one discovery per stop ---------- */
export const trailStops = [
  { id: "welcome", label: "Welcome", find: "leaf" },
  { id: "sample-activity", label: "Build your explorer", find: "footprints" },
  { id: "philosophy", label: "Little adventures", find: "acorn" },
  { id: "week", label: "A week in the village", find: "feather" },
  { id: "table", label: "Around the table", find: "cup" },
  { id: "how-it-works", label: "Growing together", find: "sprout" },
  { id: "inside", label: "Inside your village", find: "mushroom" },
  { id: "founders", label: "Bianca and Alex", find: "heart" },
  { id: "memberships", label: "Memberships", find: "map" },
  { id: "join", label: "Begin your adventure", find: "lantern" },
] as const;
