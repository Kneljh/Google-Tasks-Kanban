import React, { useState, useEffect, useCallback } from "react";
import { Layout, Plus, LogOut, RefreshCw, CheckCircle2, Circle, Clock, AlertCircle, GripVertical, Trash2, Calendar } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  defaultDropAnimationSideEffects,
  useDroppable,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GoogleTasksService, KanbanTask, TaskStatus } from "./services/googleTasksService";

// --- Types ---
interface Column {
  id: TaskStatus;
  title: string;
  icon: React.ReactNode;
  color: string;
}

const COLUMNS: Column[] = [
  { id: "todo", title: "To Do", icon: <Circle className="w-5 h-5" />, color: "bg-slate-100" },
  { id: "inprogress", title: "In Progress", icon: <Clock className="w-5 h-5" />, color: "bg-blue-50" },
  { id: "finished", title: "Finished", icon: <CheckCircle2 className="w-5 h-5" />, color: "bg-green-50" },
];

// --- Sortable Task Item ---
const SortableTaskItem: React.FC<{ task: KanbanTask; onDelete: (id: string) => void }> = ({ task, onDelete }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const formatDueDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const taskDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

    const isToday = taskDate.getTime() === today.getTime();
    const isOverdue = taskDate.getTime() < today.getTime();

    const formatted = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(date);

    let colorClass = "text-slate-400";
    if (isOverdue) colorClass = "text-red-500 font-medium";
    else if (isToday) colorClass = "text-orange-500 font-medium";

    return { formatted, colorClass };
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`bg-white p-4 rounded-xl shadow-sm border border-slate-200 group hover:shadow-md transition-shadow relative ${
        isDragging ? "opacity-30" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <button
          {...attributes}
          {...listeners}
          className="mt-1 text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-4 h-4" />
        </button>
        <div className="flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-medium text-slate-800 leading-tight">{task.title}</h4>
            <button
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onDelete(task.id);
              }}
              className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-300 hover:text-red-500 relative z-10"
              title="Delete task"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          {task.notes && (
            <p className="text-xs text-slate-500 mt-2 line-clamp-2">
              {task.notes}
            </p>
          )}
          {task.due && (
            <div className={`flex items-center gap-1 mt-3 text-[10px] ${formatDueDate(task.due).colorClass}`}>
              <Calendar className="w-3 h-3" />
              <span>{formatDueDate(task.due).formatted}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// --- Droppable Column ---
const DroppableColumn: React.FC<{ 
  column: Column; 
  tasks: KanbanTask[]; 
  isAddingTask: boolean;
  setIsAddingTask: (val: boolean) => void;
  handleAddTask: (e: React.FormEvent) => void;
  newTaskTitle: string;
  setNewTaskTitle: (val: string) => void;
  newTaskDue: string;
  setNewTaskDue: (val: string) => void;
  isSyncing: boolean;
  onDeleteTask: (id: string) => void;
}> = ({ 
  column, 
  tasks, 
  isAddingTask, 
  setIsAddingTask, 
  handleAddTask, 
  newTaskTitle, 
  setNewTaskTitle,
  newTaskDue,
  setNewTaskDue,
  isSyncing,
  onDeleteTask
}) => {
  const { setNodeRef } = useDroppable({ id: column.id });

  return (
    <div className="flex flex-col h-full min-h-[500px]">
      <div className="flex items-center justify-between mb-4 px-2">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">{column.icon}</span>
          <h3 className="font-bold text-slate-700 uppercase tracking-wider text-sm">
            {column.title}
          </h3>
          <span className="bg-slate-200 text-slate-600 text-xs font-bold px-2 py-0.5 rounded-full">
            {tasks.filter((t) => t.status === column.id).length}
          </span>
        </div>
        {column.id === "todo" && (
          <button 
            onClick={() => setIsAddingTask(!isAddingTask)}
            className={`transition-colors ${isAddingTask ? "text-blue-600" : "text-slate-400 hover:text-blue-600"}`}
          >
            <Plus className="w-5 h-5" />
          </button>
        )}
      </div>

      <div 
        ref={setNodeRef}
        className={`flex-1 rounded-2xl p-4 ${column.color} border border-slate-200/50 shadow-inner`}
      >
        {column.id === "todo" && isAddingTask && (
          <motion.form
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleAddTask}
            className="mb-4 bg-white p-3 rounded-xl shadow-sm border-2 border-blue-200"
          >
            <input
              autoFocus
              type="text"
              placeholder="Task title..."
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              className="w-full text-sm font-medium focus:outline-none mb-2"
            />
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-4 h-4 text-slate-400" />
              <input
                type="date"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                className="text-xs text-slate-600 focus:outline-none bg-slate-50 px-2 py-1 rounded"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddingTask(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 px-2 py-1"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newTaskTitle.trim() || isSyncing}
                className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                Add
              </button>
            </div>
          </motion.form>
        )}
        <SortableContext
          items={tasks.filter((t) => t.status === column.id).map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-3 min-h-[100px]">
            {tasks
              .filter((t) => t.status === column.id)
              .map((task) => (
                <SortableTaskItem key={task.id} task={task} onDelete={onDeleteTask} />
              ))}
          </div>
        </SortableContext>
      </div>
    </div>
  );
};

// --- App Component ---
export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [tasks, setTasks] = useState<KanbanTask[]>([
    {
      id: "dummy-1",
      title: "🚀 Launch Project",
      status: "todo",
      notes: "Initial setup and planning",
      updated: new Date().toISOString(),
    },
    {
      id: "dummy-2",
      title: "🎨 Design UI Mockups",
      status: "todo",
      notes: "Create high-fidelity designs in Figma",
      updated: new Date().toISOString(),
    },
    {
      id: "dummy-3",
      title: "📝 Write Documentation",
      status: "todo",
      notes: "Document API endpoints and setup guide",
      updated: new Date().toISOString(),
    },
  ]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");
  const [taskToDeleteId, setTaskToDeleteId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Check Auth Status on Mount
  useEffect(() => {
    checkAuthStatus();

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "OAUTH_SUCCESS") {
        if (event.data.tokens) {
          localStorage.setItem("google_tasks_tokens", JSON.stringify(event.data.tokens));
        }
        setIsAuthenticated(true);
        fetchTasks();
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchTasks();
    }
  }, [isAuthenticated]);

  const checkAuthStatus = async () => {
    const tokens = localStorage.getItem("google_tasks_tokens");
    if (tokens) {
      setIsAuthenticated(true);
      return;
    }

    try {
      const res = await fetch("/api/auth/status");
      const data = await res.json();
      setIsAuthenticated(data.isAuthenticated);
    } catch (error) {
      console.error("Failed to check auth status:", error);
      setIsAuthenticated(false);
    }
  };

  const fetchTasks = async () => {
    setIsSyncing(true);
    setError(null);
    try {
      const fetchedTasks = await GoogleTasksService.fetchTasks();
      setTasks((prev) => {
        const dummyTasks = prev.filter((t) => t.id.startsWith("dummy-"));
        return [...dummyTasks, ...fetchedTasks];
      });
    } catch (error: any) {
      console.error("Failed to fetch tasks:", error);
      // If unauthorized, clear local tokens
      if (error.message.includes("401") || error.message.includes("Unauthorized")) {
        localStorage.removeItem("google_tasks_tokens");
        setIsAuthenticated(false);
      }
      setError(error.message || "Failed to sync with Google Tasks. Please try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConnect = async () => {
    try {
      const res = await fetch("/api/auth/google");
      const { url } = await res.json();
      window.open(url, "google_auth", "width=600,height=700");
    } catch (error) {
      console.error("Failed to get auth URL:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      localStorage.removeItem("google_tasks_tokens");
      setIsAuthenticated(false);
      setTasks((prev) => prev.filter(t => t.id.startsWith("dummy-")));
    } catch (error) {
      console.error("Failed to logout:", error);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    setIsSyncing(true);
    setError(null);
    try {
      // Google Tasks expects ISO 8601 with time (T00:00:00Z)
      const due = newTaskDue ? `${newTaskDue}T00:00:00Z` : undefined;
      const newTask = await GoogleTasksService.createTask(newTaskTitle, undefined, due);
      setTasks((prev) => [newTask, ...prev]);
      setNewTaskTitle("");
      setNewTaskDue("");
      setIsAddingTask(false);
    } catch (error: any) {
      console.error("Failed to add task:", error);
      setError(error.message || "Failed to create task on Google Tasks.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const taskToDelete = tasks.find((t) => t.id === taskId);
    if (!taskToDelete) return;

    // Optimistic UI: Remove from state immediately
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setTaskToDeleteId(null);

    try {
      setIsSyncing(true);
      await GoogleTasksService.deleteTask(taskId);
    } catch (error: any) {
      console.error("Failed to delete task:", error);
      setError(`Failed to delete task: ${error.message}. Reverting...`);
      // Revert: Put the task back
      setTasks((prev) => [taskToDelete, ...prev]);
      setTimeout(() => setError(null), 5000);
    } finally {
      setIsSyncing(false);
    }
  };

  // --- Drag and Drop Handlers ---
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    // Find the columns
    const activeTask = tasks.find((t) => t.id === activeId);
    if (!activeTask) return;

    // Check if dropping over a column or another task
    let overColumnId: TaskStatus | null = null;
    if (COLUMNS.some((c) => c.id === overId)) {
      overColumnId = overId as TaskStatus;
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (overTask) overColumnId = overTask.status;
    }

    if (overColumnId && activeTask.status !== overColumnId) {
      setTasks((prev) => {
        const activeIndex = prev.findIndex((t) => t.id === activeId);
        const newTasks = [...prev];
        newTasks[activeIndex] = { ...activeTask, status: overColumnId! };
        return newTasks;
      });
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    // Find the task in the current state
    const activeTask = tasks.find((t) => t.id === activeId);
    if (!activeTask) return;

    // Determine the final status
    let finalStatus = activeTask.status;
    if (COLUMNS.some((c) => c.id === overId)) {
      finalStatus = overId as TaskStatus;
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (overTask) finalStatus = overTask.status;
    }

    // Optimistically update the task in the state
    const updatedTask = { ...activeTask, status: finalStatus };
    
    // Update local order and status if needed
    setTasks((prev) => {
      const oldIndex = prev.findIndex((t) => t.id === activeId);
      let newIndex = prev.findIndex((t) => t.id === overId);
      
      // If dropped on a column, move to the end of that column
      if (newIndex === -1) {
        newIndex = prev.length - 1;
      }

      const newTasks = arrayMove(prev, oldIndex, newIndex) as KanbanTask[];
      // Ensure the status is correct in the final array
      const finalIndex = newTasks.findIndex((t) => t.id === activeId);
      newTasks[finalIndex] = updatedTask;
      return newTasks;
    });

    // Sync with Google Tasks (Persistent Placeholder Mode: don't rollback on failure)
    try {
      setIsSyncing(true);
      await GoogleTasksService.updateTask(updatedTask);
    } catch (error: any) {
      console.error("Failed to update task on Google:", error);
      // Persistent Placeholder Mode: Just show a warning, don't revert local state
      setError(`Sync failed: ${error.message || "Google API error"}. Changes are saved locally.`);
      
      // Auto-clear error after 5 seconds
      setTimeout(() => setError(null), 5000);
    } finally {
      setIsSyncing(false);
    }
  };

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans">
        <div className="animate-pulse text-slate-400">Loading...</div>
      </div>
    );
  }

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : null;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <Layout className="w-6 h-6 text-blue-600" />
          <h1 className="text-xl font-bold tracking-tight">Google Tasks Kanban</h1>
        </div>

        <div className="flex items-center gap-4">
          {!isAuthenticated ? (
            <button
              onClick={handleConnect}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 shadow-sm"
            >
              Connect Google Tasks
            </button>
          ) : (
            <>
              <button
                onClick={fetchTasks}
                disabled={isSyncing}
                className="text-slate-600 hover:text-blue-600 p-2 rounded-lg transition-colors disabled:opacity-50"
                title="Sync with Google"
              >
                <RefreshCw className={`w-5 h-5 ${isSyncing ? "animate-spin" : ""}`} />
              </button>
              <button
                onClick={handleLogout}
                className="text-slate-600 hover:text-red-600 p-2 rounded-lg transition-colors"
                title="Logout"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </header>

      <main className="p-6 max-w-7xl mx-auto">
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-xl flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="bg-blue-50 p-6 rounded-full mb-6">
              <Layout className="w-12 h-12 text-blue-600" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Welcome to your Kanban Board</h2>
            <p className="text-slate-500 max-w-md mb-8">
              Connect your Google account to sync your tasks and manage them in a visual Kanban workflow.
            </p>
            <button
              onClick={handleConnect}
              className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-xl font-bold transition-all transform hover:scale-105 shadow-lg"
            >
              Get Started
            </button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {COLUMNS.map((column) => (
                <DroppableColumn
                  key={column.id}
                  column={column}
                  tasks={tasks}
                  isAddingTask={isAddingTask}
                  setIsAddingTask={setIsAddingTask}
                  handleAddTask={handleAddTask}
                  newTaskTitle={newTaskTitle}
                  setNewTaskTitle={setNewTaskTitle}
                  newTaskDue={newTaskDue}
                  setNewTaskDue={setNewTaskDue}
                  isSyncing={isSyncing}
                  onDeleteTask={(id) => setTaskToDeleteId(id)}
                />
              ))}
            </div>

            <AnimatePresence>
              {taskToDeleteId && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full border border-slate-200"
                  >
                    <div className="flex items-center gap-3 text-red-600 mb-4">
                      <AlertCircle className="w-6 h-6" />
                      <h3 className="text-lg font-bold">Delete Task?</h3>
                    </div>
                    <p className="text-slate-600 mb-6">
                      Are you sure you want to delete this task? This action cannot be undone.
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setTaskToDeleteId(null)}
                        className="flex-1 px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleDeleteTask(taskToDeleteId)}
                        className="flex-1 px-4 py-2 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            <DragOverlay dropAnimation={{
              sideEffects: defaultDropAnimationSideEffects({
                styles: {
                  active: {
                    opacity: '0.5',
                  },
                },
              }),
            }}>
              {activeTask ? (
                <div className="bg-white p-4 rounded-xl shadow-xl border-2 border-blue-500 w-[calc(100%/3-1.5rem)] max-w-[400px] rotate-2">
                  <h4 className="font-medium text-slate-800">{activeTask.title}</h4>
                  {activeTask.notes && (
                    <p className="text-xs text-slate-500 mt-2 line-clamp-2">
                      {activeTask.notes}
                    </p>
                  )}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </main>
    </div>
  );
}
