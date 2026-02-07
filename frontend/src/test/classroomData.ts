import type { ClassRoomDTO,  } from "../pages/types";

//can replace for more students
const lg_students = [
      { id: "s1", name: "Maggie Aderin-Pocock", user_status:"" },
      { id: "s2", name: "Pavan Amara", user_status:"" },
      { id: "s3", name: "Maya Angelou", user_status:"" },
      { id: "s4", name: "Grace Hopper", user_status:"" },
      { id: "s5", name: "Alan Turing", user_status:"" },
      { id: "s6", name: "Katherine Johnson", user_status:"" },
      { id: "s7", name: "Ada Lovelace", user_status:"" },
      { id: "s8", name: "James Gosling", user_status:"" },
      { id: "s9", name: "Barbara Liskov", user_status:"" },
      { id: "s10", name: "Tim Berners-Lee", user_status:"" },
      { id: "s11", name: "Linus Torvalds", user_status:"" },
      { id: "s12", name: "Guido van Rossum", user_status:"" },
      { id: "s13", name: "Margaret Hamilton", user_status:"" },
      { id: "s14", name: "Dennis Ritchie", user_status:"" },
      { id: "s15", name: "Ken Thompson", user_status:"" },
      { id: "s16", name: "Donald Knuth", user_status:"" },
      { id: "s17", name: "John McCarthy", user_status:"" },
      { id: "s18", name: "Edsger Dijkstra", user_status:"" },
      { id: "s19", name: "Niklaus Wirth", user_status:"" },
      { id: "s20", name: "Bjarne Stroustrup", user_status:"" },
    ]



export const testClassroom: ClassRoomDTO = {
    id: "1",
    name: "Research Methods",
    description: "Positivism vs Interpretivism, methods & ethics.",
    code: "133123",
    open: true,
    students: lg_students,
    decks: [
      { id: "d1", name: "Paradigms", description:"" },
      { id: "d2", name: "Ethics", description:"" },
    ],

  };

export const testRecentGames = [
     {
    id: "g1",
    dateISO: new Date().toISOString(),
    deckName: "Paradigms",
    players: ["Maggie", "Pavan"],
    winner: "Maggie",
  },
  {
    id: "g2",
    dateISO: new Date(Date.now() - 864e5).toISOString(),
    deckName: "Ethics",
    players: ["Maya", "Pavan"],
    winner: "Maya",
  },
];

export const testHardestCards = [
    {
      id: "c1",
      deck: "Paradigms",
      card: "Interpretivism vs Positivism",
      incorrectRate: 0.7,
    },
    {
      id: "c2",
      deck: "Ethics",
      card: "Informed Consent",
      incorrectRate: 0.42,
    },
  ];

  export function fakeFetch<T>(data: T, delayMs = 600): Promise<T> {
  return new Promise((resolve) => {
    const id = setTimeout(() => resolve(data), delayMs);
    // return a cancel handle if you ever need it (optional)
  });
}