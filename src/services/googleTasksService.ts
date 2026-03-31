import axios from "axios";

export type TaskStatus = "todo" | "inprogress" | "finished";

export interface GoogleTask {
  id: string;
  title: string;
  notes?: string;
  status: "needsAction" | "completed";
  due?: string; // ISO 8601 date string
  updated: string;
}

export interface KanbanTask {
  id: string;
  title: string;
  notes?: string;
  status: TaskStatus;
  due?: string;
}

export const GoogleTasksService = {
  getAuthHeader() {
    const tokens = localStorage.getItem("google_tasks_tokens");
    if (!tokens) return {};
    // Base64 encode the tokens object for the backend to parse
    const encoded = btoa(tokens);
    return { Authorization: `Bearer ${encoded}` };
  },

  async fetchTasks(): Promise<KanbanTask[]> {
    try {
      const response = await axios.get("/api/tasks", {
        headers: this.getAuthHeader(),
      });
      const googleTasks: GoogleTask[] = response.data.items || [];

      return googleTasks.map((gt) => {
        let status: TaskStatus = "todo";

        if (gt.status === "completed") {
          status = "finished";
        } else if (gt.notes && gt.notes.includes("[status:inprogress]")) {
          status = "inprogress";
        }

        // Clean up notes for display
        const cleanNotes = gt.notes?.replace("[status:inprogress]", "").trim();

        return {
          id: gt.id,
          title: gt.title,
          notes: cleanNotes,
          status,
          due: gt.due,
        };
      });
    } catch (error: any) {
      const message = error.response?.data?.error || error.message || "Unknown error";
      console.error("Error in GoogleTasksService.fetchTasks:", message);
      throw new Error(message);
    }
  },

  async updateTask(task: KanbanTask): Promise<void> {
    // Auth Guard: Don't fire if it's a dummy task
    if (task.id.startsWith("dummy-")) {
      console.log("Skipping sync for dummy task:", task.id);
      return;
    }

    try {
      let googleStatus: "needsAction" | "completed" = "needsAction";
      let googleNotes = task.notes || "";

      if (task.status === "finished") {
        googleStatus = "completed";
      } else if (task.status === "inprogress") {
        googleStatus = "needsAction";
        // Metadata Fix: Ensure [status:inprogress] is added correctly
        if (!googleNotes.includes("[status:inprogress]")) {
          googleNotes = `[status:inprogress] ${googleNotes}`.trim();
        }
      } else {
        // todo
        googleStatus = "needsAction";
        googleNotes = googleNotes.replace("[status:inprogress]", "").trim();
      }

      await axios.patch(
        `/api/tasks/${task.id}`,
        {
          status: googleStatus,
          notes: googleNotes,
          title: task.title,
          due: task.due,
        },
        {
          headers: this.getAuthHeader(),
        }
      );
    } catch (error: any) {
      const message = error.response?.data?.error || error.message || "Unknown error";
      console.error("Error in GoogleTasksService.updateTask:", message);
      throw new Error(message);
    }
  },

  async createTask(title: string, notes?: string, due?: string): Promise<KanbanTask> {
    try {
      const response = await axios.post(
        "/api/tasks",
        { title, notes, due },
        {
          headers: this.getAuthHeader(),
        }
      );
      const gt: GoogleTask = response.data;

      return {
        id: gt.id,
        title: gt.title,
        notes: gt.notes,
        status: "todo",
        due: gt.due,
      };
    } catch (error: any) {
      const message = error.response?.data?.error || error.message || "Unknown error";
      console.error("Error in GoogleTasksService.createTask:", message);
      throw new Error(message);
    }
  },

  async deleteTask(taskId: string): Promise<void> {
    // Auth Guard: Don't fire if it's a dummy task
    if (taskId.startsWith("dummy-")) {
      console.log("Skipping sync for dummy task deletion:", taskId);
      return;
    }

    try {
      await axios.delete(`/api/tasks/${taskId}`, {
        headers: this.getAuthHeader(),
      });
    } catch (error: any) {
      const message = error.response?.data?.error || error.message || "Unknown error";
      console.error("Error in GoogleTasksService.deleteTask:", message);
      throw new Error(message);
    }
  },
};
