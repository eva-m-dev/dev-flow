import { createApi } from "@reduxjs/toolkit/query/react";
import { authenticatedBaseQuery } from "./base-query";
import type { Activity, CompletionPoint, DashboardOverview, Notification, NotificationPreferences, Page, Project, ProjectDetail, ProjectInput, ProjectMember, ProjectMemberProfile, ProjectOption, ProjectQuery, Task, TaskBoardQuery, TaskComment, TaskInput, TaskQuery, TaskStatus } from "@/types/resources";
import type { User } from "@/types/auth";
import type { RootState } from "@/store/store";
import { applyBoardTask } from "@/features/kanban/board-cache";

interface Envelope<T> { data: T }

export const api = createApi({
  reducerPath: "api",
  baseQuery: authenticatedBaseQuery,
  tagTypes: ["Project", "Task", "Notification", "NotificationPreferences", "Comment", "Activity", "Dashboard"],
  endpoints: (builder) => ({
    projects: builder.query<Page<Project>, ProjectQuery>({
      query: (params) => ({ url: "/projects", params }),
      providesTags: (result) => [{ type: "Project", id: "LIST" }, ...(result?.data.map(({ id }) => ({ type: "Project" as const, id })) ?? [])],
    }),
    projectOptions: builder.query<ProjectOption[], void>({
      query: () => "/projects/options",
      transformResponse: (response: Envelope<ProjectOption[]>) => response.data,
      providesTags: [{ type: "Project", id: "LIST" }],
    }),
    project: builder.query<ProjectDetail, string>({
      query: (id) => `/projects/${encodeURIComponent(id)}`,
      transformResponse: (response: Envelope<ProjectDetail>) => response.data,
      providesTags: (_result, _error, id) => [{ type: "Project", id }],
    }),
    memberProfile: builder.query<ProjectMemberProfile, { projectId: string; memberId: string }>({
      query: ({ projectId, memberId }) => `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(memberId)}`,
      transformResponse: (response: Envelope<ProjectMemberProfile>) => response.data,
      providesTags: (_result, _error, { projectId }) => [{ type: "Project", id: projectId }],
    }),
    createProject: builder.mutation<ProjectDetail, ProjectInput>({
      query: (body) => ({ url: "/projects", method: "POST", body }),
      transformResponse: (response: Envelope<ProjectDetail>) => response.data,
      invalidatesTags: (_result, error) => error ? [] : [{ type: "Project", id: "LIST" }, "Dashboard"],
    }),
    updateProject: builder.mutation<ProjectDetail, { id: string; input: Partial<ProjectInput> }>({
      query: ({ id, input }) => ({ url: `/projects/${encodeURIComponent(id)}`, method: "PATCH", body: input }),
      transformResponse: (response: Envelope<ProjectDetail>) => response.data,
      invalidatesTags: (_result, error, { id }) => error ? [] : [{ type: "Project", id }, { type: "Project", id: "LIST" }, { type: "Task", id: "LIST" }, { type: "Activity", id }, "Dashboard"],
    }),
    deleteProject: builder.mutation<{ message: string }, string>({
      query: (id) => ({ url: `/projects/${encodeURIComponent(id)}`, method: "DELETE" }),
      transformResponse: (response: Envelope<{ message: string }>) => response.data,
      invalidatesTags: (_result, error) => error ? [] : ["Project", "Task", "Dashboard"],
    }),
    tasks: builder.query<Page<Task>, TaskQuery>({
      query: (params) => ({ url: "/tasks", params }),
      providesTags: (result) => [{ type: "Task", id: "LIST" }, ...(result?.data.map(({ id }) => ({ type: "Task" as const, id })) ?? [])],
    }),
    boardTasks: builder.query<Task[], TaskBoardQuery>({
      query: (params) => ({ url: "/tasks/board", params }),
      transformResponse: (response: Envelope<Task[]>) => response.data,
      providesTags: (result) => [{ type: "Task", id: "LIST" }, ...(result?.map(({ id }) => ({ type: "Task" as const, id })) ?? [])],
    }),
    moveTask: builder.mutation<Task, { task: Task; status: TaskStatus }>({
      query: ({ task, status }) => ({ url: `/tasks/${encodeURIComponent(task.id)}`, method: "PATCH", body: { status } }),
      transformResponse: (response: Envelope<Task>) => response.data,
      async onQueryStarted({ task, status }, { dispatch, getState, queryFulfilled }): Promise<void> {
        const now = new Date().toISOString();
        const optimistic = { ...task, status, updatedAt: now, completedAt: status === "DONE" ? task.completedAt ?? now : null };
        const patches = api.util.selectCachedArgsForQuery(getState() as RootState, "boardTasks").map((query) => {
          const patch = dispatch(api.util.updateQueryData("boardTasks", query, (draft) => { applyBoardTask(draft, optimistic, query); }));
          return { patch, query, data: api.endpoints.boardTasks.select(query)(getState() as RootState).data };
        });
        const detailPatch = dispatch(api.util.updateQueryData("task", task.id, () => optimistic));
        const detailData = api.endpoints.task.select(task.id)(getState() as RootState).data;
        try {
          const { data: saved } = await queryFulfilled;
          for (const { query } of patches) dispatch(api.util.updateQueryData("boardTasks", query, (draft) => { applyBoardTask(draft, saved, query); }));
          dispatch(api.util.updateQueryData("task", task.id, () => saved));
        } catch {
          // Do not rewind a cache replaced by a newer server response. The caller displays the error.
          for (const { patch, query, data } of patches) {
            if (api.endpoints.boardTasks.select(query)(getState() as RootState).data === data) patch.undo();
          }
          if (api.endpoints.task.select(task.id)(getState() as RootState).data === detailData) detailPatch.undo();
          dispatch(api.util.invalidateTags([{ type: "Task", id: "LIST" }]));
        }
      },
      invalidatesTags: (_result, error, { task }) => error ? [] : [{ type: "Task", id: task.id }, { type: "Task", id: "LIST" }, { type: "Activity", id: task.projectId }, "Dashboard"],
    }),
    task: builder.query<Task, string>({
      query: (id) => `/tasks/${encodeURIComponent(id)}`,
      transformResponse: (response: Envelope<Task>) => response.data,
      providesTags: (_result, _error, id) => [{ type: "Task", id }, { type: "Task", id: "LIST" }],
    }),
    createTask: builder.mutation<Task, TaskInput>({
      query: (body) => ({ url: "/tasks", method: "POST", body }),
      transformResponse: (response: Envelope<Task>) => response.data,
      invalidatesTags: (_result, error, { projectId }) => error ? [] : [{ type: "Task", id: "LIST" }, { type: "Project", id: projectId }, { type: "Project", id: "LIST" }, { type: "Activity", id: projectId }, "Notification", "Dashboard"],
    }),
    updateTask: builder.mutation<Task, { id: string; input: Partial<Omit<TaskInput, "projectId">> }>({
      query: ({ id, input }) => ({ url: `/tasks/${encodeURIComponent(id)}`, method: "PATCH", body: input }),
      transformResponse: (response: Envelope<Task>) => response.data,
      invalidatesTags: (_result, error, { id }) => error ? [] : [{ type: "Task", id }, { type: "Task", id: "LIST" }, "Activity", "Notification", "Dashboard"],
    }),
    deleteTask: builder.mutation<{ message: string }, { id: string; projectId: string }>({
      query: ({ id }) => ({ url: `/tasks/${encodeURIComponent(id)}`, method: "DELETE" }),
      transformResponse: (response: Envelope<{ message: string }>) => response.data,
      invalidatesTags: (_result, error, { id, projectId }) => error ? [] : [{ type: "Task", id }, { type: "Task", id: "LIST" }, { type: "Project", id: projectId }, { type: "Project", id: "LIST" }, { type: "Activity", id: projectId }, "Notification", "Dashboard"],
    }),
    inviteMember: builder.mutation<{ message: string }, { projectId: string; email: string; role: "ADMIN" | "MEMBER" }>({
      query: ({ projectId, ...body }) => ({ url: `/projects/${encodeURIComponent(projectId)}/invitations`, method: "POST", body }),
      transformResponse: (response: Envelope<{ message: string }>) => response.data,
      invalidatesTags: (_result, error, { projectId }) => error ? [] : [{ type: "Activity", id: projectId }, "Dashboard"],
    }),
    acceptInvitation: builder.mutation<{ projectId: string }, string>({
      query: (token) => ({ url: "/invitations/accept", method: "POST", body: { token } }),
      transformResponse: (response: Envelope<{ projectId: string }>) => response.data,
      invalidatesTags: (_result, error) => error ? [] : ["Project", "Task", "Notification", "Dashboard"],
    }),
    changeMemberRole: builder.mutation<ProjectMember, { projectId: string; memberId: string; role: "ADMIN" | "MEMBER" }>({
      query: ({ projectId, memberId, role }) => ({ url: `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(memberId)}`, method: "PATCH", body: { role } }),
      transformResponse: (response: Envelope<ProjectMember>) => response.data,
      invalidatesTags: (_result, error, { projectId }) => error ? [] : [{ type: "Project", id: projectId }, { type: "Activity", id: projectId }, "Dashboard"],
    }),
    removeMember: builder.mutation<{ message: string }, { projectId: string; memberId: string }>({
      query: ({ projectId, memberId }) => ({ url: `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(memberId)}`, method: "DELETE" }),
      transformResponse: (response: Envelope<{ message: string }>) => response.data,
      invalidatesTags: (_result, error, { projectId }) => error ? [] : [{ type: "Project", id: projectId }, { type: "Activity", id: projectId }, { type: "Task", id: "LIST" }, "Dashboard"],
    }),
    taskComments: builder.query<TaskComment[], string>({
      query: (id) => `/tasks/${encodeURIComponent(id)}/comments`,
      transformResponse: (response: Envelope<TaskComment[]>) => response.data,
      providesTags: (_result, _error, id) => [{ type: "Comment", id }],
    }),
    addComment: builder.mutation<TaskComment, { taskId: string; projectId: string; content: string }>({
      query: ({ taskId, content }) => ({ url: `/tasks/${encodeURIComponent(taskId)}/comments`, method: "POST", body: { content } }),
      transformResponse: (response: Envelope<TaskComment>) => response.data,
      invalidatesTags: (_result, error, { taskId, projectId }) => error ? [] : [{ type: "Comment", id: taskId }, { type: "Activity", id: projectId }, "Dashboard"],
    }),
    projectActivity: builder.query<{ items: Activity[]; meta: Page<Activity>["meta"] }, { id: string; page: number }>({
      query: ({ id, page }) => ({ url: `/projects/${encodeURIComponent(id)}/activity`, params: { page } }),
      transformResponse: (response: Envelope<{ items: Activity[]; meta: Page<Activity>["meta"] }>) => response.data,
      providesTags: (_result, _error, { id }) => [{ type: "Activity", id }],
    }),
    notifications: builder.query<{ items: Notification[]; unreadCount: number; meta: Page<Notification>["meta"] }, { page: number; unreadOnly?: boolean } | void>({
      query: (params) => ({ url: "/notifications", params: params || undefined }),
      transformResponse: (response: Envelope<{ items: Notification[]; unreadCount: number; meta: Page<Notification>["meta"] }>) => response.data,
      providesTags: ["Notification"],
    }),
    markNotificationRead: builder.mutation<{ message: string }, string>({
      query: (id) => ({ url: `/notifications/${encodeURIComponent(id)}/read`, method: "PATCH" }),
      transformResponse: (response: Envelope<{ message: string }>) => response.data,
      invalidatesTags: (_result, error) => error ? [] : ["Notification"],
    }),
    notificationPreferences: builder.query<NotificationPreferences, void>({
      query: () => "/users/me/preferences",
      transformResponse: (response: Envelope<NotificationPreferences>) => response.data,
      providesTags: ["NotificationPreferences"],
    }),
    updateNotificationPreferences: builder.mutation<NotificationPreferences, NotificationPreferences>({
      query: (body) => ({ url: "/users/me/preferences", method: "PATCH", body }),
      transformResponse: (response: Envelope<NotificationPreferences>) => response.data,
      invalidatesTags: (_result, error) => error ? [] : ["NotificationPreferences"],
    }),
    dashboardOverview: builder.query<DashboardOverview, void>({
      query: () => "/dashboard/overview",
      transformResponse: (response: Envelope<DashboardOverview>) => response.data,
      providesTags: ["Dashboard"],
    }),
    dashboardAnalytics: builder.query<CompletionPoint[], void>({
      query: () => "/dashboard/analytics",
      transformResponse: (response: Envelope<CompletionPoint[]>) => response.data,
      providesTags: ["Dashboard"],
    }),
    updateTheme: builder.mutation<User, User["theme"]>({
      query: (theme) => ({ url: "/users/me/theme", method: "PATCH", body: { theme } }),
      transformResponse: (response: Envelope<User>) => response.data,
    }),
    updateProfile: builder.mutation<User, Pick<User, "name" | "avatarUrl">>({
      query: (body) => ({ url: "/users/me", method: "PATCH", body }),
      transformResponse: (response: Envelope<User>) => response.data,
      invalidatesTags: (_result, error) => error ? [] : ["Project", "Task", "Comment", "Activity", "Dashboard"],
    }),
  }),
});
export const {
  useProjectsQuery, useProjectOptionsQuery, useProjectQuery, useMemberProfileQuery, useCreateProjectMutation, useUpdateProjectMutation, useDeleteProjectMutation,
  useTasksQuery, useTaskQuery, useCreateTaskMutation, useUpdateTaskMutation, useDeleteTaskMutation,
  useBoardTasksQuery, useMoveTaskMutation,
  useInviteMemberMutation, useAcceptInvitationMutation, useChangeMemberRoleMutation, useRemoveMemberMutation,
  useTaskCommentsQuery, useAddCommentMutation, useProjectActivityQuery, useNotificationsQuery, useMarkNotificationReadMutation,
  useNotificationPreferencesQuery, useUpdateNotificationPreferencesMutation,
  useDashboardOverviewQuery, useDashboardAnalyticsQuery, useUpdateThemeMutation, useUpdateProfileMutation,
} = api;
