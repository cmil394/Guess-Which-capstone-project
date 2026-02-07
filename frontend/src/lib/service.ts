import type { ClassRoomDTO, DeckDTO, SettingTemplate, ClassRoomPatch, ClassRoomSummary } from "../pages/types";
import api from "./http";


const dtoToSummary = (c: ClassRoomDTO): ClassRoomSummary => ({
  id: c.id,
  name: c.name,
  description: c.description,
  code: c.code,
  open: c.open,
  studentCount: c.students?.length ?? 0,
  deckCount: c.decks?.length ?? 0,
});


//---- CLASROOM API ----

// Create
export async function addClassroomApi(): Promise<ClassRoomDTO> {
  const body = {
    name: "New Classroom",
    description: "Default description",
    open: true,
  };

  const res = await api.post<ClassRoomDTO>("/api/classrooms", body);
  return res.data;
}

// Get all (mine)
export async function getMyClassroomsAPI(): Promise<ClassRoomDTO[]> {
    const res = await api.get<ClassRoomDTO[]>("/api/classrooms/mine");
    return res.data;
}

export async function getClassroomsSummaryAPI(): Promise<ClassRoomSummary[]> {
    const res = await api.get<ClassRoomSummary[]>("/api/classrooms/mine");
    return res.data;
}

export async function addClassroomAsSummary(...args: Parameters<typeof addClassroomApi>) {
  const dto = await addClassroomApi(...args);   // returns ClassRoomDTO
  return dtoToSummary(dto);                     // return ClassRoomSummary
}

// Get (id)
export async function getClassroomAPI(id:string): Promise<ClassRoomDTO> {
    const res = await api.get<ClassRoomDTO>(`/api/classrooms/${id}`);
    return res.data;
}

// Patch
export async function patchClassroomAPI(patch: ClassRoomPatch, id:string): Promise<ClassRoomDTO> {  
  const { data } = await api.patch<ClassRoomDTO>(`/api/classrooms/${id}`, patch);
  return data;
}

export async function deleteClassroomAPI(id: string, ) {
  return api.delete(`/api/classrooms/${id}`)
}

// Attach Deck
export async function attachDeckAPI(id: string, decks: DeckDTO[]): Promise<ClassRoomDTO> {
  const deckIds = decks.map((d) => d.id); 
  const res = await api.post<ClassRoomDTO>(`/api/classrooms/${id}/decks`, { deckIds });
  return res.data;
}

// Remove an attached Deck
export async function removeClassroomDeckAPI(id: string, deckId: string) {
  return api.delete(`/api/classrooms/${id}/decks/${deckId}`); // 204 expected
}

// Join a classroom
export async function joinClassroomAPI(id: string) {
  return api.post(`/api/classrooms/${encodeURIComponent(id)}/join`, {});
}

//Leave a classroom
export async function leaveClassroomAPI(id: string) {
  return api.post(`/api/classrooms/${encodeURIComponent(id)}/leave`, {});
}


//----------------------



//---- DECK API ----

//add template deck
export async function addDeckApi(): Promise<DeckDTO> {
    const body = {
        name: "New Deck",
        description: "Default description",
        };

    const res = await api.post<DeckDTO>("/api/decks", body);
    return res.data;
    }

//get all decks
export async function getDecksAPI(): Promise<DeckDTO[]> {
  const res = await api.get<DeckDTO[]>("/api/decks/mine");
  return res.data;
}

// Delete
export async function deleteDeckAPI( id:string) {  
  await api.delete<SettingTemplate>(`/api/decks/${id}`);
}

// Patch


//---- TEMPLATES API ----

// Get
export async function getMyTemplatesAPI(): Promise<SettingTemplate[]> {
    const res = await api.get<SettingTemplate[]>("/api/templates");
    return res.data;
}

// Post
export async function createTemplateApi(): Promise<SettingTemplate> {
  const body = {
        name: `Default Template`,
        description: `Default Description`,
        cap: 10,
        mode: "arena",
        time_setting: 300,
        increment: 5,
        allow_fs: true,
        card_num: 15,
        deck: "default",
        lobby_time: 900,  //new
        role: true,
        max_pen: 5,

      };

      const res = await api.post<SettingTemplate>("/api/templates", body);
      return res.data;
  };

// Patch
export async function patchTemplateAPI(patch: Partial<SettingTemplate>, id:string): Promise<SettingTemplate> {  
  const { data } = await api.patch<SettingTemplate>(`/api/templates/${id}`, patch);
  return data;
}

// Delete
export async function deleteTemplateAPI( id:string) {  
  await api.delete<SettingTemplate>(`/api/templates/${id}`);
}






export async function addDecksToClassroomAPI(classroomId: string, deckIds: string[]) {
  const res = await api.post<String[]>(`/api/classrooms/${classroomId}/decks`, deckIds);
  return res.data
}