/*
  Site content in one place so copy can be reviewed and edited without
  touching components. Anything not yet confirmed by Bianca and Alex is
  marked `draft: true` and renders with a visible placeholder label.
*/

export const publicNav = [
  { href: "/learn", label: "Learn" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/sample-activities", label: "Sample Activities" },
  { href: "/founders", label: "Meet the Founders" },
  { href: "/memberships", label: "Memberships" },
  { href: "/faq", label: "FAQ" },
] as const;

export const familyLinks = [
  { href: "/inquiry", label: "Family Inquiry" },
  { href: "/sign-in", label: "Sign In" },
] as const;

export const hero = {
  eyebrow: "Weekly plans for ages 2–6",
  line1: "Playful learning",
  line2: "that fits your family's week.",
  lede: "Guided activities, printables and gentle prompts for parents and caregivers. Built around the time you actually have.",
  primary: { href: "/#sample-activity", label: "See a Sample Activity" },
  secondary: { href: "/inquiry", label: "Tell Me About Your Family" },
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

export const founders = {
  names: "Bianca and Alex",
  // Draft until Bianca and Alex supply their own story.
  draft: true,
  quote: "We wanted learning at home to feel like a walk in the woods, not homework.",
  body: "Village Explorers was started by Bianca and Alex to give busy families a simple, warm way to keep learning going at home, with the people already caring for their children.",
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
    a: "Our plans are written for children aged 2 to 6. Activities come in versions for different ages, and for siblings learning together.",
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
