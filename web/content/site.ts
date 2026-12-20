/*
  Site content in one place so copy can be reviewed and edited without
  touching components. Anything not yet confirmed by Bianca and Alex is
  marked `draft: true` and renders with a visible placeholder label.
*/

// Each tab has its own page and a matching section on the homepage. On the
// homepage the tabs scroll to the section; everywhere else they open the page.
export const publicNav = [
  { href: "/learn", section: "philosophy", label: "Learn" },
  { href: "/how-it-works", section: "how-it-works", label: "How It Works" },
  { href: "/sample-activities", section: "sample-activity", label: "Sample Activities" },
  { href: "/founders", section: "founders", label: "Meet the Founders" },
  { href: "/memberships", section: "memberships", label: "Memberships" },
  { href: "/faq", section: "faq", label: "FAQ" },
] as const;

/*
  One enrollment action, one label, one route. Joining starts with the family
  inquiry on /sign-up (accounts stay invitation-only), so every "join" call to
  action on the site uses these. "Sign In" stays separate for members.
*/
export const join = {
  href: "/sign-up",
  label: "Join the Village",
  note: "Joining starts with a short inquiry. No payment and no account yet.",
} as const;

export const familyLinks = [
  { href: join.href, label: join.label },
  { href: "/sign-in", label: "Sign In" },
] as const;

export const hero = {
  eyebrow: "Weekly plans from birth to age 5",
  line1: "Playful learning",
  line2: "that fits your family's week.",
  lede: "Guided activities, printables and gentle prompts for parents and caregivers. Built around the time you actually have.",
  primary: { href: "/#sample-activity", label: "See a Sample Activity" },
  secondary: { href: join.href, label: join.label },
};

export const philosophy = [
  {
    title: "Curiosity leads",
    body: "We start from what your child already wonders about: puddles, diggers, the moon. Learning follows the question.",
  },
  {
    title: "Small and often",
    body: "Ten to twenty minutes, a few times a week, with what's already in the kitchen drawer. Short enough to actually happen.",
  },
  {
    title: "The whole village",
    body: "Parents, grandparents and nannies all get the same plan and the same simple guidance, so the learning carries on whoever is home.",
  },
  {
    title: "Their own way",
    body: "Every activity can be done more than one way. A child who moves, a child who watches and a child who talks all get a way in.",
  },
];

export const steps = [
  {
    title: "Tell us about your family",
    body: "Your child's age, what they love right now, and how much time your week really has.",
  },
  {
    title: "We plan the week",
    body: "A short plan arrives with a few guided activities, a printable and a question to ask afterwards.",
  },
  {
    title: "Explore, then share back",
    body: "Tell us what clicked and what didn't. Next week's plan is shaped by what your child actually did.",
  },
];

export type AgeBand = "2-3" | "4-5" | "together";

export const sampleActivity = {
  title: "Leaf Rubbing Treasure Map",
  theme: "Outdoor",
  minutes: 15,
  ask: "Which leaf has the most lines?",
  materials: ["Three or more leaves", "Crayons with the paper peeled off", "One sheet of plain paper", "A flat surface"],
  bands: {
    "2-3": {
      label: "Ages 2–3",
      tip: "Let them choose the leaves. Sorting is half the learning.",
      steps: [
        "Collect three leaves together on a short walk.",
        "Tape the leaves under the paper so they don't slide.",
        "Rub the side of a crayon over the paper and watch the leaf appear.",
        "Point to each shape and name it together: big, small, pointy.",
      ],
    },
    "4-5": {
      label: "Ages 4–5",
      tip: "Ask them to guess which leaf will show the most lines before they rub it.",
      steps: [
        "Find five different leaves and lay them in a row.",
        "Draw a winding path on the paper, then place a leaf under each stop.",
        "Rub each leaf to make a stop on the treasure map.",
        "Count the lines on each leaf and write or draw the number beside it.",
      ],
    },
    together: {
      label: "Siblings together",
      tip: "Give each child a job: the older one draws the path, the younger one picks the leaves.",
      steps: [
        "The younger child collects the leaves; the older child draws the map path.",
        "Take turns placing a leaf under each stop.",
        "Rub the stops together, one crayon each.",
        "The older child asks the question; the younger one points to the answer.",
      ],
    },
  } satisfies Record<AgeBand, { label: string; tip: string; steps: string[] }>,
};

/*
  Founder biographies come from the original Village Explorers Website
  Mockup (Village_Explorers_Website_Mockup.docx, "Meet the Founders"),
  in Bianca's and Alex's own first-person words. Strength labels are
  drawn only from facts stated there.
*/
export const founders = {
  mission:
    "Two co-founders, both fluent in American Sign Language, who build weekly activity plans together and adapt them so more children can join in.",
  people: [
    {
      first: "Bianca",
      name: "Bianca Caruthers",
      photo: "/founders/bianca.jpg",
      role: "Co-founder · Early childhood educator and nanny",
      strengths: ["Infant classroom teaching", "In-home care", "B.A. Education, in progress", "ASL"],
      bio: [
        "I’m Bianca, a co-founder of Village Explorers and an early childhood educator and nanny in the Columbus area. I love finding ways for children to learn through everyday routines. A library trip can spark a week of exploring a new interest, and sorting socks can become a matching game. I also use American Sign Language (ASL).",
        "My background includes teaching infants in a classroom and caring for children in their homes. I’m pursuing a bachelor’s degree in education at Franklin University. At Village Explorers, I create weekly themes and individualized activity plans that fit each child’s interests, abilities, and family routines. I work with Alex to adapt activities so more children can join in.",
      ],
    },
    {
      first: "Alex",
      name: "Alex Tussing",
      photo: "/founders/alex.jpg",
      role: "Co-founder · Adapted activities and inclusive play",
      strengths: ["Six years nannying, newborn to 10", "Former RBT", "STNA", "Fluent in ASL"],
      bio: [
        "I’m Alex Tussing, a co-founder of Village Explorers. I work alongside Bianca to create activity plans and adapt them so children with disabilities and different learning needs can participate in ways that work for them. I’m also fluent in American Sign Language (ASL).",
        "I’m originally from Cincinnati and have spent about six years nannying for children from newborns through age 10, including children with disabilities. I previously worked as a Registered Behavior Technician (RBT), providing in-home sessions for autistic children in the Columbus area. My background also includes experience as a State Tested Nursing Assistant (STNA).",
        "My favorite part of nannying has been the lasting bonds I’ve built with the children I’ve cared for and their families. Those relationships are what I treasure most about this work, and they’re what I’m excited to build with families at Village Explorers.",
      ],
    },
  ],
};

export const membershipIncludes = [
  "A weekly plan with short guided activities",
  "A printable packet for the week",
  "Caregiver notes for every activity",
  "A child profile that grows with your explorer",
  "Feedback that shapes the next week's plan",
];

export const faqs = [
  {
    q: "What ages is Village Explorers for?",
    a: "Our plans are written for children from birth to age 5: 0–6 months, 6–12 months, 1–2, 2–3 and 4–5. Activities come in versions for different ages, and for siblings learning together.",
  },
  {
    q: "Is this a school or a homeschool curriculum?",
    a: "Neither. It's a weekly learning plan for families, designed to fit around your week, whether your child is at home, in care, or in preschool part of the time.",
  },
  {
    q: "How much time does it take each week?",
    a: "Most activities take 10 to 20 minutes and use things you already have. You choose how many to do; nothing is graded or overdue.",
  },
  {
    q: "Can our nanny or grandparents use it too?",
    a: "Yes. Families will be able to invite caregivers with their own access, so everyone looking after your child sees the same plan and guidance.",
  },
  {
    q: "What happens to information about my child?",
    a: "We are building privacy and consent into the platform before any family accounts open. We won't collect information about children until secure accounts, access controls and our privacy policy are in place.",
  },
  {
    q: "How much does a membership cost?",
    a: "Plans and pricing are still being finalised. Send a family inquiry and we'll let you know as soon as memberships open.",
  },
];
