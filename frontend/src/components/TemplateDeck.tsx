export function downloadTemplate(kind: "csv" | "txt") {
  const csv =
    "title,description,category,tags\n" +
    '"Advocacy or Participatory","Reality is critically deconstructed and co-created through the interaction between the individual and the world","Paradigm","qualitative, critical, social-justice"\n' +
    '"Kaupapa Māori Research","Centres Māori perspectives, values, and aspirations with an approach that is decolonising and transformative and that provides meaningful change for Māori communities","Approach","indigenous, community, decolonising"\n' +
    '"Focus Groups","Group discussions with participants to explore opinions and experiences","Methods","qualitative, interview, group"\n' +
    '"Constructivism","Knowledge is co-constructed by individuals and contexts; emphasizes subjective meanings","Paradigm","interpretivism, epistemology"\n' +
    '"Ethnography","In-depth study of cultures and social interactions through immersive observation","Approach","fieldwork, observation, qualitative"\n' +
    '"Surveys","Structured questionnaires to collect data from larger samples","Methods","quantitative, questionnaire, measurement"\n';

  const txt = [
    "# One card per line: title | description | category | tags",
    "# tags: comma or semicolon separated (e.g., tag1, tag2; tag3)",
    "",
    "Advocacy or Participatory | Reality is critically deconstructed and co-created through the interaction between the individual and the world | Paradigm | qualitative, critical, social-justice",
    "Kaupapa Māori Research | Centres Māori perspectives, values, and aspirations with an approach that is decolonising and transformative and that provides meaningful change for Māori communities | Approach | indigenous; community; decolonising",
    "Focus Groups | Group discussions with participants to explore opinions and experiences | Methods | qualitative, interview, group",
    "Constructivism | Knowledge is co-constructed by individuals and contexts; emphasizes subjective meanings | Paradigm | interpretivism, epistemology",
    "Ethnography | In-depth study of cultures and social interactions through immersive observation | Approach | fieldwork, observation, qualitative",
    "Surveys | Structured questionnaires to collect data from larger samples | Methods | quantitative, questionnaire, measurement",
    "",
  ].join("\n");

  const blob = new Blob([kind === "csv" ? csv : txt], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = kind === "csv" ? "deck_template.csv" : "deck_template.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}