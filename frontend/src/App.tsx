import { useEffect, useState, type FormEvent } from 'react'
import { API_URL } from './config'
import { notify } from './notify'
import './App.css'
import './design/tokens.css'
import './design/accents.css'
import './design/projects.css'
import './design/tabs.css'
import {
  Bell,
  FolderKanban,
  Handshake,
  House,
  ListChecks,
  LogOut,
  MessageSquare,
  Calendar,
  Lock,
  Search,
  User,
  UserRound,
  Users,
} from 'lucide-react'
import { Landing } from './landing/Landing'
import { AuthPanel } from './landing/AuthPanel'
import { HomeView } from './dashboard/HomeView'

type AuthMode = 'login' | 'signup'
type DashboardTab = 'Home' | 'Projects' | 'Teammates' | 'Connections' | 'Messages' | 'My Work' | 'Profile'

type Student = {
  id: number
  full_name: string
  college: string
  email: string
  skills: string | null
  department: string | null
  year_of_study: string | null
  interests: string | null
  portfolio_url: string | null
}

export type SkillMatch = {
  score: number
  matched: string[]
  related: string[]
  missing: string[]
  engine: string
}

type SuggestedTeammate = {
  student: { id: number; full_name: string; college: string; skills: string | null; department: string | null }
  match: SkillMatch
}

type Project = {
  id: number
  title: string
  description: string
  required_skills: string
  owner_id: number
  owner_name: string
  owner_college: string
  status: string
  created_at: string
}

type ProjectApplication = {
  id: number
  project_id: number
  student_id: number
  message: string | null
  status: string
  created_at: string | null
  student_name: string
  student_college: string
}

type Teammate = {
  id: number
  full_name: string
  college: string
  skills: string | null
  department: string | null
  year_of_study: string | null
  interests: string | null
  portfolio_url: string | null
}

type Notification = {
  id: number
  user_id: number
  message: string
  type: string
  project_id: number | null
  is_read: boolean
  created_at: string | null
}

type ConnectionRequest = {
  id: number
  sender_id: number
  receiver_id: number
  status: 'Pending' | 'Accepted' | 'Rejected'
  created_at: string | null
}

type ChatMessage = {
  id: number
  sender_id: number
  receiver_id: number
  content: string
  is_read: boolean
  created_at: string | null
}
type Task = {
  id: number
  project_id: number
  title: string
  description: string | null
  assigned_to_id: number | null
  created_by_id: number
  status: string
  created_at: string | null
  due_date: string | null
}

type TaskComment = {
  id: number
  task_id: number
  student_id: number
  content: string
  created_at: string | null
}

type ConversationSummary = {
  lastMessage: ChatMessage | null
  unreadCount: number
}

function getTaskDeadlineLabel(task: Task): string {
  if (!task.due_date) return 'No deadline'
  if (task.status === 'Completed') return `Due ${new Date(`${task.due_date}T00:00:00`).toLocaleDateString()} · Completed`

  const due = new Date(`${task.due_date}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dueDay = new Date(due)
  dueDay.setHours(0, 0, 0, 0)
  const daysRemaining = Math.round((dueDay.getTime() - today.getTime()) / 86400000)

  if (daysRemaining < 0) return `Overdue by ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) === 1 ? '' : 's'}`
  if (daysRemaining === 0) return 'Due today'
  if (daysRemaining === 1) return 'Due tomorrow'
  if (daysRemaining <= 7) return `Due in ${daysRemaining} days`
  return `Due ${due.toLocaleDateString()}`
}

function getTaskDeadlineClass(task: Task): string {
  if (!task.due_date) return 'no-deadline'
  if (task.status === 'Completed') return 'deadline-completed'

  const due = new Date(`${task.due_date}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  due.setHours(0, 0, 0, 0)

  if (due.getTime() < today.getTime()) return 'deadline-overdue'
  if (due.getTime() === today.getTime()) return 'deadline-today'
  return 'deadline-upcoming'
}

function taskMatchesDeadlineFilter(task: Task, filter: string): boolean {
  if (filter === 'All') return true
  if (filter === 'No Deadline') return !task.due_date
  if (!task.due_date || task.status === 'Completed') return false

  const due = new Date(`${task.due_date}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  due.setHours(0, 0, 0, 0)
  const daysRemaining = Math.round((due.getTime() - today.getTime()) / 86400000)

  if (filter === 'Overdue') return daysRemaining < 0
  if (filter === 'Due Soon') return daysRemaining >= 0 && daysRemaining <= 7
  return true
}

function App() {
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [currentStudent, setCurrentStudent] = useState<Student | null>(null)
  // True while we check a saved token on page load, so the landing page does not flash.
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() => {
    try {
      return Boolean(sessionStorage.getItem('skillbridge_token'))
    } catch {
      return false
    }
  })

  const [projects, setProjects] = useState<Project[]>([])
  const [matches, setMatches] = useState<Record<number, SkillMatch>>({})
  const [suggestFor, setSuggestFor] = useState<number | null>(null)
  const [suggestions, setSuggestions] = useState<SuggestedTeammate[]>([])
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false)
  const [suggestError, setSuggestError] = useState('')
  const [projectSearch, setProjectSearch] = useState('')
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [myProjects, setMyProjects] = useState<Project[]>([])
  const [isLoadingMyProjects, setIsLoadingMyProjects] = useState(false)
  const [myProjectsError, setMyProjectsError] = useState('')

  const [applications, setApplications] = useState<ProjectApplication[]>([])
  const [isLoadingApplications, setIsLoadingApplications] = useState(false)
  const [myApplications, setMyApplications] = useState<ProjectApplication[]>([])
  const [isLoadingMyApplications, setIsLoadingMyApplications] = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null)
  // Connection feature states
  const [receivedRequests, setReceivedRequests] = useState<ConnectionRequest[]>([])
  const [sentRequests, setSentRequests] = useState<ConnectionRequest[]>([])
  const [myConnections, setMyConnections] = useState<Teammate[]>([])
  const [connectionLoading, setConnectionLoading] = useState(false)
  // Private messaging states
  const [activeChatStudent, setActiveChatStudent] = useState<Teammate | null>(null)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  // Task Management States
  const [projectTasks, setProjectTasks] = useState<Task[]>([])
  const [assignedTasks, setAssignedTasks] = useState<Task[]>([])
  
const [isLoadingAssignedTasks, setIsLoadingAssignedTasks] = useState(false)
const [assignedTasksError, setAssignedTasksError] = useState('')
  const [taskStatusFilter, setTaskStatusFilter] = useState('All')
  const [taskDeadlineFilter, setTaskDeadlineFilter] = useState('All')
  const [isLoadingTasks, setIsLoadingTasks] = useState(false)
  const [taskError, setTaskError] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDescription, setTaskDescription] = useState('')
  const [taskDueDate, setTaskDueDate] = useState('')
  const [taskAssignedTo, setTaskAssignedTo] = useState<number | ''>('')
  const [isCreatingTask, setIsCreatingTask] = useState(false)
  const [selectedTaskProject, setSelectedTaskProject] = useState<number | null>(null)
  const [expandedTaskComments, setExpandedTaskComments] = useState<number | null>(null)
  const [taskComments, setTaskComments] = useState<Record<number, TaskComment[]>>({})
  const [taskCommentDrafts, setTaskCommentDrafts] = useState<Record<number, string>>({})
  const [taskCommentLoading, setTaskCommentLoading] = useState<number | null>(null)
  const [taskCommentSending, setTaskCommentSending] = useState<number | null>(null)
  const [taskCommentErrors, setTaskCommentErrors] = useState<Record<number, string>>({})
  const [messageDraft, setMessageDraft] = useState('')
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0)
  const [isLoadingChat, setIsLoadingChat] = useState(false)
  const [isSendingMessage, setIsSendingMessage] = useState(false)
  const [chatError, setChatError] = useState('')
  const [conversationSummaries, setConversationSummaries] = useState<Record<number, ConversationSummary>>({})
  const [teammateSearch, setTeammateSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [teammates, setTeammates] = useState<Teammate[]>([])
  const [selectedTeammate, setSelectedTeammate] =
  useState<(typeof teammates)[number] | null>(null);
  const [isLoadingTeammates, setIsLoadingTeammates] = useState(false)
  const [teammateError, setTeammateError] = useState('')

  const [isLoadingProjects, setIsLoadingProjects] = useState(false)
  const [projectError, setProjectError] = useState('')
  const [showCreateProject, setShowCreateProject] = useState(false)
  const [isCreatingProject, setIsCreatingProject] = useState(false)
  const [createProjectMessage, setCreateProjectMessage] = useState('')
  const [activeTab, setActiveTab] = useState<DashboardTab>('Home')

  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false)
  const profileFields = [
    currentStudent?.department,
    currentStudent?.year_of_study,
    currentStudent?.skills,
    currentStudent?.interests,
    currentStudent?.portfolio_url
  ];
  
  const profileCompletion = Math.round(
    (profileFields.filter(field => field && field.trim() !== '').length / 5) * 100
  );
  const handleCreateProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const projectData = {
      title: formData.get('title') as string,
      description: formData.get('description') as string,
      required_skills: formData.get('required_skills') as string,
    }

    setIsCreatingProject(true)
    setCreateProjectMessage('')

    try {
      const token = sessionStorage.getItem('skillbridge_token')
      const response = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(projectData),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not create project')

      setProjects((previous) => [data, ...previous])
      setMyProjects((previous) => [data, ...previous])
      setCreateProjectMessage('Project created successfully! 🎉')
      form.reset()
      setShowCreateProject(false)
    } catch (error) {
      setCreateProjectMessage(
        error instanceof Error ? error.message : 'Something went wrong'
      )
    } finally {
      setIsCreatingProject(false)
    }
  }

  // Edit a project. This single handler is used from both Projects and My Work.
  const handleUpdateProject = async (
    event: FormEvent<HTMLFormElement>,
    projectId: number
  ) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const projectData = {
      title: (formData.get('title') as string).trim(),
      description: (formData.get('description') as string).trim(),
      required_skills: (formData.get('required_skills') as string).trim(),
    }

    try {
      const token = sessionStorage.getItem('skillbridge_token')
      const response = await fetch(
        `${API_URL}/projects/${projectId}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(projectData),
        }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not update project')

      setProjects((previous) =>
        previous.map((project) => project.id === projectId ? data : project)
      )
      setMyProjects((previous) =>
        previous.map((project) => project.id === projectId ? data : project)
      )
      setSelectedProject((previous) =>
        previous?.id === projectId ? data : previous
      )
      setEditingProject(null)
      notify('Project updated successfully! 🎉')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }

  // Only one delete handler is declared in this file.
  const handleDeleteProject = async (projectId: number) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this project? This will also delete its applications.'
    )
    if (!confirmed) return

    try {
      const token = sessionStorage.getItem('skillbridge_token')
      const response = await fetch(
        `${API_URL}/projects/${projectId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      )

      // Some DELETE endpoints return JSON; others return an empty 204 response.
      const responseText = await response.text()
      let data: { detail?: string } = {}
      if (responseText) {
        try {
          data = JSON.parse(responseText)
        } catch {
          data = {}
        }
      }
      if (!response.ok) {
        throw new Error(data.detail || 'Could not delete project')
      }

      setProjects((previous) =>
        previous.filter((project) => project.id !== projectId)
      )
      setMyProjects((previous) =>
        previous.filter((project) => project.id !== projectId)
      )
      if (selectedProject?.id === projectId) setSelectedProject(null)
      if (selectedProjectId === projectId) {
        setSelectedProjectId(null)
        setApplications([])
      }
      notify('Project deleted successfully!')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }
  const handleUpdateProjectStatus = async (
    projectId: number,
    newStatus: "Open" | "Closed"
  ) => {
    try {
      const token = sessionStorage.getItem('skillbridge_token')
      if (!token) throw new Error('Please log in first.')
  
      const response = await fetch(
        `${API_URL}/projects/${projectId}/status`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: newStatus }),
        }
      )
  
      const data = await response.json()
  
      if (!response.ok) {
        throw new Error(data.detail || 'Could not update project status')
      }
  
      setProjects((previous) =>
        previous.map((project) =>
          project.id === projectId
            ? { ...project, status: newStatus }
            : project
        )
      )
  
      setMyProjects((previous) =>
        previous.map((project) =>
          project.id === projectId
            ? { ...project, status: newStatus }
            : project
        )
      )
  
      notify(`Project ${newStatus === "Open" ? "reopened" : "closed"} successfully!`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }
  const handleApplyToProject = async (projectId: number) => {
    const applicationMessage = window.prompt(
      'Why are you interested in joining this project?'
    )
    if (applicationMessage === null) return
    if (!applicationMessage.trim()) {
      notify('Please enter an application message.')
      return
    }

    try {
      const token = sessionStorage.getItem('skillbridge_token')
      if (!token) throw new Error('Please log in first.')

      const response = await fetch(
        `${API_URL}/projects/${projectId}/apply`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ message: applicationMessage }),
        }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not submit application')

      await handleViewMyApplications()
      notify('Application submitted successfully! 🎉')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }

  const handleViewApplications = async (projectId: number) => {
    setSelectedProjectId(projectId)
    setIsLoadingApplications(true)
    setApplications([])

    try {
      const token = sessionStorage.getItem('skillbridge_token')
      const response = await fetch(
        `${API_URL}/projects/${projectId}/applications`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not load applications')
      setApplications(data)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setIsLoadingApplications(false)
    }
  }

  const fetchProjectApplications = async (projectId: number) => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return

    try {
      const response = await fetch(
        `${API_URL}/projects/${projectId}/applications`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.detail || 'Could not load project applications')
      }

      setApplications((previous) => [
        ...previous.filter((application) => application.project_id !== projectId),
        ...data,
      ])
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'Could not load team members'
      )
    }
  }

  const handleViewMyApplications = async () => {
    setIsLoadingMyApplications(true)
    try {
      const token = sessionStorage.getItem('skillbridge_token')
      const response = await fetch(`${API_URL}/applications/mine`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not load your applications')
      setMyApplications(data)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setIsLoadingMyApplications(false)
    }
  }

  const handleUpdateApplicationStatus = async (
    applicationId: number,
    status: 'Accepted' | 'Rejected'
  ) => {
    try {
      const token = sessionStorage.getItem('skillbridge_token')
      const response = await fetch(
        `${API_URL}/applications/${applicationId}/status?status=${status}`,
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not update application')

      setApplications((previous) =>
        previous.map((application) =>
          application.id === applicationId ? { ...application, status } : application
        )
      )
      notify(`Application ${status.toLowerCase()} successfully!`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }

  const fetchNotifications = async () => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return

    try {
      const [notificationsResponse, countResponse] = await Promise.all([
        fetch(`${API_URL}/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/notifications/unread-count`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])

      if (!notificationsResponse.ok || !countResponse.ok) {
        throw new Error('Could not load notifications')
      }

      const notificationsData: Notification[] = await notificationsResponse.json()
      const countData: { unread_count: number } = await countResponse.json()

      setNotifications(notificationsData)
      setUnreadCount(countData.unread_count)
    } catch (error) {
      console.error('Error fetching notifications:', error)
    }
  }

  const handleMarkNotificationAsRead = async (notificationId: number) => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return

    try {
      const response = await fetch(
        `${API_URL}/notifications/${notificationId}/read`,
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not mark notification as read')

      setNotifications((previous) =>
        previous.map((notification) =>
          notification.id === notificationId
            ? { ...notification, is_read: true }
            : notification
        )
      )
      await fetchNotifications()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }

  const handleMarkAllNotificationsAsRead = async () => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return

    try {
      const response = await fetch(`${API_URL}/notifications/read-all`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not mark notifications as read')

      setNotifications((previous) =>
        previous.map((notification) => ({ ...notification, is_read: true }))
      )
      setUnreadCount(0)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }

  const handleOpenNotification = async (notification: Notification) => {
    if (!notification.is_read) {
      await handleMarkNotificationAsRead(notification.id)
    }

    setNotificationsOpen(false)

    if (notification.project_id !== null) {
      const relatedProject = projects.find(
        (project) => project.id === notification.project_id
      )
      setActiveTab('Projects')
      if (relatedProject) setSelectedProject(relatedProject)
    }
  }

  const handleUpdateProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) {
      notify('Please log in again.')
      return
    }

    const profileData = {
      skills: formData.get('skills'),
      department: formData.get('department'),
      year_of_study: formData.get('year_of_study'),
      interests: formData.get('interests'),
      portfolio_url: formData.get('portfolio_url'),
    }

    try {
      const response = await fetch(`${API_URL}/profile/me`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(profileData),
      })
      if (!response.ok) throw new Error('Failed to update profile')
      const updatedStudent = await response.json()
      setCurrentStudent(updatedStudent)
      notify('Profile updated successfully!')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update profile. Please try again.')
    }
  }

  useEffect(() => {
    if (!currentStudent) return
    const fetchProjects = async () => {
      setIsLoadingProjects(true)
      setProjectError('')
      try {
        const response = await fetch(`${API_URL}/projects`)
        if (!response.ok) throw new Error('Failed to fetch projects')
        const data: Project[] = await response.json()
        setProjects(data)
      } catch (error) {
        setProjectError(error instanceof Error ? error.message : 'Something went wrong')
      } finally {
        setIsLoadingProjects(false)
      }
    }
    fetchProjects()
  }, [currentStudent])

  // AI skill match for every open project from other students.
  useEffect(() => {
    if (!currentStudent) return
    let cancelled = false
    const loadMatches = async () => {
      try {
        const token = sessionStorage.getItem('skillbridge_token')
        const response = await fetch(`${API_URL}/projects/recommended`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) return
        const data: { project: Project; match: SkillMatch }[] = await response.json()
        if (cancelled) return
        const next: Record<number, SkillMatch> = {}
        data.forEach((item) => {
          next[item.project.id] = item.match
        })
        setMatches(next)
      } catch {
        // Matching is a bonus; the project list still works without it.
      }
    }
    loadMatches()
    return () => {
      cancelled = true
    }
  }, [currentStudent, currentStudent?.skills, projects.length])

  const toggleSuggestions = async (projectId: number) => {
    if (suggestFor === projectId) {
      setSuggestFor(null)
      return
    }
    setSuggestFor(projectId)
    setSuggestions([])
    setSuggestError('')
    setIsLoadingSuggestions(true)
    try {
      const token = sessionStorage.getItem('skillbridge_token')
      const response = await fetch(`${API_URL}/projects/${projectId}/suggested-teammates`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error('Could not load suggestions')
      setSuggestions(await response.json())
    } catch (error) {
      setSuggestError(error instanceof Error ? error.message : 'Could not load suggestions')
    } finally {
      setIsLoadingSuggestions(false)
    }
  }

  useEffect(() => {
    if (!currentStudent) return
    const fetchTeammates = async () => {
      setIsLoadingTeammates(true)
      setTeammateError('')
      try {
        const token = sessionStorage.getItem('skillbridge_token')
        const response = await fetch(`${API_URL}/students`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) throw new Error('Failed to fetch students')
        const data: Teammate[] = await response.json()
        setTeammates(data)
      } catch (error) {
        setTeammateError(error instanceof Error ? error.message : 'Something went wrong')
      } finally {
        setIsLoadingTeammates(false)
      }
    }
    fetchTeammates()
  }, [currentStudent])
  // Load the conversation with one accepted connection and mark incoming messages as read.
  const fetchConversation = async (studentId: number) => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return

    try {
      const response = await fetch(`${API_URL}/messages/${studentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not load conversation')
      setChatMessages(data)

      const readResponse = await fetch(`${API_URL}/messages/${studentId}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!readResponse.ok) {
        const readData = await readResponse.json()
        throw new Error(readData.detail || 'Could not update read status')
      }
      await fetchUnreadMessageCount()
      setChatError('')
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setIsLoadingChat(false)
    }
  }
  useEffect(() => {
    if (!currentStudent || !activeChatStudent) {
      setChatMessages([])
      return
    }
  
    setIsLoadingChat(true)
    fetchConversation(activeChatStudent.id)
  }, [currentStudent?.id, activeChatStudent?.id])
  const fetchUnreadMessageCount = async () => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return
    try {
      const response = await fetch(`${API_URL}/messages/unread-count`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) return
      const data = await response.json()
      setUnreadMessagesCount(data.unread_count || 0)
    } catch (error) {
      console.error('Could not load unread message count:', error)
    }
  }

  // Load the latest message and unread count for every accepted connection.
  const fetchConversationSummaries = async () => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token || !currentStudent) return

    try {
      const results = await Promise.all(
        myConnections.map(async (student) => {
          const response = await fetch(`${API_URL}/messages/${student.id}`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          if (!response.ok) return null

          const messages: ChatMessage[] = await response.json()
          const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null
          const unreadCount = messages.filter(
            (msg) => msg.receiver_id === currentStudent.id && !msg.is_read
          ).length

          return { studentId: student.id, summary: { lastMessage, unreadCount } }
        })
      )

      setConversationSummaries((previous) => {
        const updated = { ...previous }
        results.forEach((result) => {
          if (result) updated[result.studentId] = result.summary
        })
        return updated
      })
    } catch (error) {
      console.error('Could not load conversation summaries:', error)
    }
  }

  
const handleSendMessage = async (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault()
  const content = messageDraft.trim()
  if (!content || !activeChatStudent || isSendingMessage) return

  const token = sessionStorage.getItem('skillbridge_token')
  if (!token) {
    setChatError('Please log in again to send messages.')
    return
  }

  setIsSendingMessage(true)
  setChatError('')

  try {
    const response = await fetch(
      `${API_URL}/messages/${activeChatStudent.id}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.detail || 'Message could not be sent')
    }

    // Add the message only if it is not already present.
    setChatMessages((previous) => {
      if (previous.some((msg) => msg.id === data.id)) {
        return previous
      }

      return [...previous, data]
    })

    setMessageDraft('')
    await fetchUnreadMessageCount()

  } catch (error) {
    setChatError(
      error instanceof Error ? error.message : 'Something went wrong'
    )
  } finally {
    setIsSendingMessage(false)
  }
}

  // Load received requests, sent requests and accepted connections.
  const fetchConnections = async () => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return

    try {
      const [receivedRes, sentRes, connectionsRes] = await Promise.all([
        fetch(`${API_URL}/connections/requests/received`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/connections/requests/sent`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/connections`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])

      if (!receivedRes.ok || !sentRes.ok || !connectionsRes.ok) {
        throw new Error('Could not load connection information')
      }

      const receivedData: ConnectionRequest[] = await receivedRes.json()
      const sentData: ConnectionRequest[] = await sentRes.json()
      const connectionsData: Teammate[] = await connectionsRes.json()

      setReceivedRequests(receivedData)
      setSentRequests(sentData)
      setMyConnections(connectionsData)
    } catch (error) {
      console.error('Error fetching connections:', error)
    }
  }
  const fetchMyAssignedTasks = async () => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return
  
    setIsLoadingAssignedTasks(true)
    setAssignedTasksError('')
  
    try {
      const response = await fetch(
        `${API_URL}/tasks/assigned`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )
  
      const data = await response.json()
  
      if (!response.ok) {
        throw new Error(data.detail || 'Could not fetch assigned tasks')
      }
  
      setAssignedTasks(data)
    } catch (error) {
      setAssignedTasksError(
        error instanceof Error ? error.message : 'Something went wrong'
      )
    } finally {
      setIsLoadingAssignedTasks(false)
    }
  }
  useEffect(() => {
    if (currentStudent) {
      fetchMyAssignedTasks()
    }
  }, [currentStudent?.id])
  const fetchProjectTasks = async (projectId: number) => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return
  
    setIsLoadingTasks(true)
    setTaskError('')
  
    try {
      const response = await fetch(
        `${API_URL}/projects/${projectId}/tasks`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )
  
      const data = await response.json()
  
      if (!response.ok) {
        throw new Error(data.detail || 'Could not fetch tasks')
      }
  
      setProjectTasks(data)
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'Something went wrong'
      )
    } finally {
      setIsLoadingTasks(false)
    }
  }
  const handleCreateTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
  
    if (!selectedTaskProject || !taskTitle.trim()) return
  
    const token = sessionStorage.getItem('skillbridge_token')
  
    if (!token) {
      setTaskError('Please log in again.')
      return
    }
  
    setIsCreatingTask(true)
    setTaskError('')
  
    try {
      const response = await fetch(
        `${API_URL}/projects/${selectedTaskProject}/tasks`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: taskTitle.trim(),
            description: taskDescription.trim() || null,
            assigned_to_id: taskAssignedTo === '' ? null : taskAssignedTo,
            due_date: taskDueDate || null,
          }),
        }
      )
  
      const data = await response.json()
  
      if (!response.ok) {
        throw new Error(data.detail || 'Could not create task')
      }
  
      setTaskTitle('')
      setTaskDescription('')
      setTaskDueDate('')
      setTaskAssignedTo('')
  
      await fetchProjectTasks(selectedTaskProject)
  
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'Something went wrong'
      )
    } finally {
      setIsCreatingTask(false)
    }
  }

const handleUpdateTaskStatus = async (
  taskId: number,
  newStatus: string
) => {
  const token = sessionStorage.getItem('skillbridge_token')

  if (!token) {
    setTaskError('Please log in again.')
    return
  }

  setTaskError('')

  try {
    const response = await fetch(
      `${API_URL}/tasks/${taskId}/status`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
        }),
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.detail || 'Could not update task status')
    }

    setProjectTasks((previousTasks) =>
      previousTasks.map((task) =>
        task.id === taskId ? data : task
      )
    )
    setAssignedTasks((previousTasks) =>
      previousTasks.map((task) =>
        task.id === taskId ? data : task
      )
    )
  } catch (error) {
    setTaskError(
      error instanceof Error ? error.message : 'Something went wrong'
    )
  }
}
const handleUpdateTaskAssignment = async (
  taskId: number,
  assignedToId: number | null
) => {
  const token = sessionStorage.getItem('skillbridge_token')

  try {
    const response = await fetch(
      `${API_URL}/tasks/${taskId}/assignment`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assigned_to_id: assignedToId,
        }),
      }
    )

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.detail || 'Could not update task assignment')
    }

    setProjectTasks((previous) =>
      previous.map((task) => task.id === taskId ? data : task)
    )

    setAssignedTasks((previous) =>
      previous.map((task) => task.id === taskId ? data : task)
    )

    setTaskError('')
  } catch (error) {
    setTaskError(
      error instanceof Error ? error.message : 'Something went wrong'
    )
  }
}
  const fetchTaskComments = async (taskId: number) => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return

    setTaskCommentLoading(taskId)
    setTaskCommentErrors((previous) => ({ ...previous, [taskId]: '' }))

    try {
      const response = await fetch(`${API_URL}/tasks/${taskId}/comments`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not load task comments')
      setTaskComments((previous) => ({ ...previous, [taskId]: data }))
    } catch (error) {
      setTaskCommentErrors((previous) => ({
        ...previous,
        [taskId]: error instanceof Error ? error.message : 'Could not load comments',
      }))
    } finally {
      setTaskCommentLoading(null)
    }
  }

  const toggleTaskComments = async (taskId: number) => {
    if (expandedTaskComments === taskId) {
      setExpandedTaskComments(null)
      return
    }

    setExpandedTaskComments(taskId)
    await fetchTaskComments(taskId)
  }

  const handleAddTaskComment = async (taskId: number) => {
    const content = (taskCommentDrafts[taskId] || '').trim()
    const token = sessionStorage.getItem('skillbridge_token')
    if (!content || !token || taskCommentSending === taskId) return

    setTaskCommentSending(taskId)
    setTaskCommentErrors((previous) => ({ ...previous, [taskId]: '' }))

    try {
      const response = await fetch(`${API_URL}/tasks/${taskId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not add comment')

      setTaskComments((previous) => ({
        ...previous,
        [taskId]: [...(previous[taskId] || []), data],
      }))
      setTaskCommentDrafts((previous) => ({ ...previous, [taskId]: '' }))
    } catch (error) {
      setTaskCommentErrors((previous) => ({
        ...previous,
        [taskId]: error instanceof Error ? error.message : 'Could not add comment',
      }))
    } finally {
      setTaskCommentSending(null)
    }
  }

  const renderTaskComments = (task: Task) => (
    <div className="task-comments-section">
      <button
        type="button"
        className="task-comments-toggle"
        onClick={() => void toggleTaskComments(task.id)}
      >
        {expandedTaskComments === task.id ? 'Hide discussion' : '💬 View discussion'}
        {taskComments[task.id] ? ` (${taskComments[task.id].length})` : ''}
      </button>

      {expandedTaskComments === task.id && (
        <div className="task-comments-panel">
          {taskCommentLoading === task.id ? (
            <p>Loading comments...</p>
          ) : (
            <>
              {taskCommentErrors[task.id] && (
                <p className="project-error">{taskCommentErrors[task.id]}</p>
              )}
              {(taskComments[task.id] || []).length === 0 ? (
                <p className="task-comments-empty">No comments yet. Start the discussion.</p>
              ) : (
                <div className="task-comments-list">
                  {(taskComments[task.id] || []).map((comment) => {
                    const author = comment.student_id === currentStudent?.id
                      ? currentStudent.full_name
                      : teammates.find((student) => student.id === comment.student_id)?.full_name
                        || `Student #${comment.student_id}`
                    return (
                      <div className="task-comment" key={comment.id}>
                        <strong>{author}</strong>
                        <p>{comment.content}</p>
                        {comment.created_at && (
                          <small>{new Date(comment.created_at).toLocaleString()}</small>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              <form
                className="task-comment-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void handleAddTaskComment(task.id)
                }}
              >
                <input
                  type="text"
                  value={taskCommentDrafts[task.id] || ''}
                  onChange={(event) => setTaskCommentDrafts((previous) => ({
                    ...previous,
                    [task.id]: event.target.value,
                  }))}
                  placeholder="Write a comment..."
                  maxLength={2000}
                />
                <button
                  type="submit"
                  disabled={!(taskCommentDrafts[task.id] || '').trim() || taskCommentSending === task.id}
                >
                  {taskCommentSending === task.id ? 'Sending...' : 'Comment'}
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  )

  // Send a connection request to another student.
  const handleConnect = async (receiverId: number) => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) {
      notify('Please log in again.')
      return
    }

    try {
      setConnectionLoading(true)
      const response = await fetch(`${API_URL}/connections/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ receiver_id: receiverId }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Unable to send connection request')

      notify('Connection request sent successfully!')
      await fetchConnections()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setConnectionLoading(false)
    }
  }

  // Accept or reject a received connection request.
  const handleConnectionResponse = async (
    requestId: number,
    status: 'Accepted' | 'Rejected'
  ) => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) {
      notify('Please log in again.')
      return
    }

    try {
      const response = await fetch(
        `${API_URL}/connections/requests/${requestId}/status?status=${status}`,
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Unable to update request')

      notify(data.message || `Request ${status.toLowerCase()} successfully`)
      await fetchConnections()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Something went wrong')
    }
  }

  useEffect(() => {
    if (!currentStudent) {
      setUnreadMessagesCount(0)
      return
    }
    fetchUnreadMessageCount()
    const unreadInterval = window.setInterval(fetchUnreadMessageCount, 15000)
    return () => window.clearInterval(unreadInterval)
  }, [currentStudent])

  

  useEffect(() => {
    if (!currentStudent) {
      setReceivedRequests([])
      setSentRequests([])
      setMyConnections([])
      setConversationSummaries({})
      return
    }

    fetchConnections()
  }, [currentStudent])

  useEffect(() => {
    if (!currentStudent || activeTab !== 'Messages' || myConnections.length === 0) return

    fetchConversationSummaries()
    const summaryInterval = window.setInterval(fetchConversationSummaries, 10000)
    return () => window.clearInterval(summaryInterval)
  }, [currentStudent, activeTab, myConnections])

  useEffect(() => {
    if (!currentStudent) return
    const fetchMyProjects = async () => {
      setIsLoadingMyProjects(true)
      setMyProjectsError('')
      try {
        const token = sessionStorage.getItem('skillbridge_token')
        const response = await fetch(`${API_URL}/projects/mine`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) throw new Error('Failed to fetch your projects')
        const data: Project[] = await response.json()
        setMyProjects(data)
      } catch (error) {
        setMyProjectsError(error instanceof Error ? error.message : 'Something went wrong')
      } finally {
        setIsLoadingMyProjects(false)
      }
    }
    fetchMyProjects()
  }, [currentStudent])

  useEffect(() => {
    if (!currentStudent) return
    const fetchApplications = async () => {
      try {
        const token = sessionStorage.getItem('skillbridge_token')
        const response = await fetch(`${API_URL}/applications/mine`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.detail || 'Could not load applications')
        setMyApplications(data)
      } catch (error) {
        console.error('Error fetching applications:', error)
      }
    }
    fetchApplications()
  }, [currentStudent])

  useEffect(() => {
    if (!currentStudent) {
      setNotifications([])
      setUnreadCount(0)
      return
    }

    setIsLoadingNotifications(true)
    fetchNotifications().finally(() => setIsLoadingNotifications(false))

    // Refresh periodically so newly received notifications appear without re-login.
    const notificationInterval = window.setInterval(fetchNotifications, 30000)
    return () => window.clearInterval(notificationInterval)
  }, [currentStudent])

  useEffect(() => {
    if (!currentStudent || !activeChatStudent) return
  
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return
  
    let socket: WebSocket | null = null
    let reconnectTimer: number | undefined
    let shouldReconnect = true
  
    const connectWebSocket = () => {
      if (!shouldReconnect) return
  
      socket = new WebSocket(
        `${API_URL.replace(/^http/, 'ws')}/ws/messages/${activeChatStudent.id}?token=${encodeURIComponent(token)}`
      )
  
      socket.onopen = () => {
        console.log('WebSocket connected successfully')
      }
  
      socket.onmessage = async (event) => {
        try {
          const data = JSON.parse(event.data)
  
          if (data.type === 'new_message' || data.type === 'message_sent') {
            const newMessage: ChatMessage = data.message
  
            setChatMessages((previousMessages) => {
              if (previousMessages.some((msg) => msg.id === newMessage.id)) {
                return previousMessages
              }
  
              return [...previousMessages, newMessage]
            })
  
            if (data.type === 'new_message') {
              await fetch(
                `${API_URL}/messages/${activeChatStudent.id}/read`,
                {
                  method: 'PUT',
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                }
              )
  
              fetchUnreadMessageCount()
              fetchConversationSummaries()
            }
          }
  
          if (data.type === 'messages_read') {
            const readIds: number[] = data.message_ids
  
            setChatMessages((previousMessages) =>
              previousMessages.map((msg) =>
                readIds.includes(msg.id)
                  ? { ...msg, is_read: true }
                  : msg
              )
            )
          }
        } catch (error) {
          console.error('Error processing WebSocket message:', error)
        }
      }
  
      socket.onerror = (error) => {
        console.error('WebSocket connection error:', error)
      }
  
      socket.onclose = (event) => {
        console.log('WebSocket disconnected', event.code, event.reason)
      
        if (shouldReconnect) {
          console.log('Reconnecting in 3 seconds...')
      
          reconnectTimer = window.setTimeout(() => {
            connectWebSocket()
          }, 3000)
        }
      }
    }
  
    connectWebSocket()
  
    return () => {
      shouldReconnect = false
  
      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer)
      }
  
      socket?.close()
    }
  }, [currentStudent, activeChatStudent?.id])
  
  // Restore the session after a page refresh using the saved token.
  useEffect(() => {
    const token = sessionStorage.getItem('skillbridge_token')
    if (!token) return
    let cancelled = false
    const restoreSession = async () => {
      try {
        const response = await fetch(`${API_URL}/me`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) {
          // Token is expired or invalid: clear it and show the landing page.
          sessionStorage.removeItem('skillbridge_token')
          return
        }
        const student: Student = await response.json()
        if (!cancelled) setCurrentStudent(student)
      } catch {
        // Backend unreachable: keep the token so a later refresh can retry.
      } finally {
        if (!cancelled) setIsRestoringSession(false)
      }
    }
    restoreSession()
    return () => {
      cancelled = true
    }
  }, [])

  function openAuth(mode: AuthMode) {
    setAuthMode(mode)
    setMessage('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    const form = event.currentTarget
    const formData = new FormData(form)

    if (authMode === 'login') {
      const loginData = {
        email: formData.get('email'),
        password: formData.get('password'),
      }
      setIsSubmitting(true)
      try {
        const response = await fetch(`${API_URL}/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(loginData),
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.detail || 'Login failed')
        sessionStorage.setItem('skillbridge_token', data.access_token)
        setCurrentStudent(data.student)
        setAuthMode(null)
        setMessage('')
        form.reset()
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Something went wrong.')
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    const studentData = {
      full_name: formData.get('full_name'),
      college: formData.get('college'),
      email: formData.get('email'),
      password: formData.get('password'),
    }

    try {
      setIsSubmitting(true)
      const response = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(studentData),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Registration failed. Please try again.')
      setMessage(`Welcome to SkillBridge, ${data.full_name}! Account created successfully.`)
      form.reset()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const filteredProjects = projects.filter((project) =>
    `${project.title} ${project.required_skills}`
      .toLowerCase()
      .includes(projectSearch.toLowerCase()),
  )

  if (isRestoringSession) {
    return (
      <div className="session-loading" role="status" aria-live="polite">
        <span className="session-loading-dot" aria-hidden="true" />
        Loading your workspace
      </div>
    )
  }

  if (currentStudent) {
    const menuItems: DashboardTab[] = ['Home', 'Projects', 'Teammates', 'Connections', 'Messages', 'My Work', 'Profile']

    return (
      <div className="dashboard-layout">
        <aside className="dashboard-sidebar">
          <div className="sidebar-logo">Skill<span>Bridge</span></div>
          <nav className="sidebar-menu">
            {menuItems.map((item) => (
              <button
                key={item}
                className={`sidebar-item ${activeTab === item ? 'active' : ''}`}
                onClick={() => setActiveTab(item)}
              >
                <span>
                  {{
                    Home: <House size={20} aria-hidden="true" />,
                    Projects: <FolderKanban size={20} aria-hidden="true" />,
                    Teammates: <Users size={20} aria-hidden="true" />,
                    Connections: <Handshake size={20} aria-hidden="true" />,
                    Messages: <MessageSquare size={20} aria-hidden="true" />,
                    'My Work': <ListChecks size={20} aria-hidden="true" />,
                    Profile: <UserRound size={20} aria-hidden="true" />,
                  }[item]}
                </span>
                {item}
                {item === 'Messages' && unreadMessagesCount > 0 && (
                  <span className="sidebar-message-count">
                    {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-user">
              <div className="user-avatar">{currentStudent.full_name.charAt(0).toUpperCase()}</div>
              <div><strong>{currentStudent.full_name}</strong><small>Student</small></div>
            </div>
            <button
              className="sidebar-logout"
              onClick={() => {
                sessionStorage.removeItem('skillbridge_token')
                setCurrentStudent(null)
                setNotifications([])
                setUnreadCount(0)
                setReceivedRequests([])
                setSentRequests([])
                setMyConnections([])
                setActiveChatStudent(null)
                setChatMessages([])
                setUnreadMessagesCount(0)
                setNotificationsOpen(false)
                setActiveTab('Home')
              }}
            >
              <LogOut size={16} aria-hidden="true" /> Log out
            </button>
          </div>
        </aside>

        <main className="dashboard-main">
          <header className="dashboard-topbar">
            <div><h2>{activeTab}</h2></div>

            <div className="topbar-actions">
              <div className="notification-wrapper">
                <button
                  type="button"
                  className="notification-bell"
                  aria-label={`Notifications, ${unreadCount} unread`}
                  onClick={() => setNotificationsOpen((open) => !open)}
                >
                  <Bell size={20} aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="notification-count">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="notification-dropdown">
                    <div className="notification-dropdown-header">
                      <div>
                        <h3>Notifications</h3>
                        <p>{unreadCount} unread</p>
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          className="mark-all-read-btn"
                          onClick={handleMarkAllNotificationsAsRead}
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>

                    <div className="notification-list">
                      {isLoadingNotifications ? (
                        <p className="notification-empty">Loading notifications...</p>
                      ) : notifications.length === 0 ? (
                        <p className="notification-empty">You're all caught up! No notifications yet.</p>
                      ) : (
                        notifications.map((notification) => (
                          <button
                            type="button"
                            key={notification.id}
                            className={`notification-item ${notification.is_read ? 'read' : 'unread'}`}
                            onClick={() => handleOpenNotification(notification)}
                          >
                            <span className="notification-item-dot">
                              {notification.is_read ? '○' : '●'}
                            </span>
                            <span className="notification-item-content">
                              <span>{notification.message}</span>
                              <small>
                                {notification.created_at
                                  ? new Date(notification.created_at).toLocaleString()
                                  : 'Recently'}
                              </small>
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="topbar-avatar">{currentStudent.full_name.charAt(0).toUpperCase()}</div>
            </div>
          </header>

          {activeTab === 'Home' && (
            <HomeView
              student={currentStudent}
              projects={projects}
              matches={matches}
              myProjectsCount={myProjects.length}
              myApplications={myApplications}
              isLoadingApplications={isLoadingMyApplications}
              teammatesCount={teammates.length}
              notifications={notifications}
              onNavigate={setActiveTab}
              onPostProject={() => {
                setCreateProjectMessage('')
                setShowCreateProject(true)
                setActiveTab('Projects')
              }}
              onOpenNotification={(id) => {
                const notification = notifications.find((item) => item.id === id)
                if (notification) handleOpenNotification(notification)
              }}
            />
          )}

          {activeTab === 'Projects' && (
            <section className="projects-page">
              {createProjectMessage && <p className="project-success-message">{createProjectMessage}</p>}
              <div className="projects-heading">
                <div>
                  <h1>Discover projects</h1>
                  <p>Explore ideas, learn new skills and build something amazing.</p>
                </div>
                <div className="project-search">
                  <Search size={18} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search projects by title or skills..."
                    value={projectSearch}
                    onChange={(event) => setProjectSearch(event.target.value)}
                  />
                </div>
                <div className="project-count"><strong>{projects.length}</strong><span>Open and closed projects</span></div>
              </div>

              {!showCreateProject ? (
                <button
                  className="create-project-button"
                  onClick={() => {
                    setCreateProjectMessage('')
                    setShowCreateProject(true)
                  }}
                >
                  Post a project
                </button>
              ) : (
                <form className="create-project-form" onSubmit={handleCreateProject}>
                  <div className="create-form-heading">
                    <h2>Create a new project</h2>
                    <button
                      type="button"
                      className="close-form-button"
                      onClick={() => setShowCreateProject(false)}
                    >✕</button>
                  </div>
                  <label>Project Title</label>
                  <input name="title" type="text" placeholder="e.g. AI-Powered Study Planner" minLength={3} maxLength={150} required />
                  <label>Project Description</label>
                  <textarea name="description" placeholder="Describe your project idea and what you want to build..." minLength={10} required rows={4} />
                  <label>Required Skills</label>
                  <input name="required_skills" type="text" placeholder="e.g. Python, React, Machine Learning" minLength={2} maxLength={300} required />
                  <button type="submit" className="submit-project-button" disabled={isCreatingProject}>
                    {isCreatingProject ? 'Publishing' : 'Publish project'}
                  </button>
                </form>
              )}

              {isLoadingProjects && <p className="projects-status" role="status">Loading projects</p>}
              {projectError && <p className="project-error">{projectError}</p>}
              {!isLoadingProjects && !projectError && projects.length === 0 && (
                <div className="dashboard-placeholder">
                  <div className="feature-icon">💡</div><h2>No projects yet</h2>
                  <p>Post the first project and other students can apply to join.</p>
                </div>
              )}

              {!isLoadingProjects && !projectError && projects.length > 0 && filteredProjects.length === 0 && (
                <div className="projects-empty">
                  <h2>No projects match “{projectSearch}”</h2>
                  <p>Try a different skill or title, or clear the search.</p>
                  <button type="button" className="create-project-btn" onClick={() => setProjectSearch('')}>
                    Clear search
                  </button>
                </div>
              )}

              <div className="projects-grid">
                {filteredProjects.map((project) => (
                    <article className="project-card" key={project.id}>
                      <div className="project-card-top">
                      <span className={`project-status ${project.status.toLowerCase()}`}>
                        {project.status}
                      </span>
                        <span className="project-id">PROJECT #{project.id}</span>
                      </div>
                      <h2>{project.title}</h2>
                      <p className="project-description">{project.description}</p>
                      <div className="project-skills">
                        <strong>Required Skills</strong>
                        <div className="skill-tags">
                          {project.required_skills.split(',').map((skill) => (
                            <span key={skill.trim()}>{skill.trim()}</span>
                          ))}
                        </div>
                      </div>
                      {matches[project.id] && project.owner_id !== currentStudent.id && (
                        <div className="match-meter" title="How well your skills cover this project">
                          <div className="match-meter-head">
                            <span>Skill match</span>
                            <strong>{matches[project.id].score}%</strong>
                          </div>
                          <div className="match-meter-track">
                            <div className="match-meter-fill" style={{ width: `${matches[project.id].score}%` }} />
                          </div>
                          <p className="match-meter-note">
                            {matches[project.id].matched.length > 0 && <>You have {matches[project.id].matched.join(', ')}. </>}
                            {matches[project.id].related.length > 0 && <>Close: {matches[project.id].related.join('; ')}. </>}
                            {matches[project.id].missing.length > 0 && <>Missing {matches[project.id].missing.join(', ')}.</>}
                          </p>
                        </div>
                      )}
                      <button className="create-project-btn" onClick={() => setSelectedProject(project)}>
                        View details
                      </button>
                      {project.owner_id === currentStudent.id && (
                        <>
                          <button className="create-project-btn" onClick={() => toggleSuggestions(project.id)}>
                            {suggestFor === project.id ? 'Hide suggested teammates' : 'Suggest teammates'}
                          </button>
                          {suggestFor === project.id && (
                            <div className="suggest-panel">
                              {isLoadingSuggestions && <p className="projects-status" role="status">Finding the best fits</p>}
                              {suggestError && <p className="project-error">{suggestError}</p>}
                              {!isLoadingSuggestions && !suggestError && suggestions.length === 0 && (
                                <p className="projects-status">No other students have joined yet.</p>
                              )}
                              <ul>
                                {suggestions.map((item) => (
                                  <li key={item.student.id}>
                                    <div>
                                      <strong>{item.student.full_name}</strong>
                                      <span>{item.student.college}</span>
                                      <span className="suggest-skills">
                                        {item.match.matched.length > 0 ? `Covers ${item.match.matched.join(', ')}` : 'No skills in common yet'}
                                      </span>
                                    </div>
                                    <b>{item.match.score}%</b>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </>
                      )}
                      <div className="project-card-footer">
                        <span><User size={15} aria-hidden="true" /> {project.owner_name}</span>
                        <span>
                          <Calendar size={15} aria-hidden="true" />{' '}
                          {new Date(project.created_at).toLocaleDateString()}
                        </span>
                      </div>

{(project.owner_id === currentStudent.id ||
  myApplications.some(
    (app) => app.project_id === project.id && app.status === 'Accepted'
  )) && (
  <div className="task-workspace-section">

    <button
      className="create-project-btn"
      onClick={() => {
        if (selectedTaskProject === project.id) {
          setSelectedTaskProject(null)
          setProjectTasks([])
        } else {
          setSelectedTaskProject(project.id)
          setTaskError('')
          setTaskStatusFilter('All')
          fetchProjectTasks(project.id)
          if (project.owner_id === currentStudent.id) {
            fetchProjectApplications(project.id)
          }
        }
      }}
    >
      {selectedTaskProject === project.id
        ? 'Close task workspace'
        : 'Manage tasks'}
    </button>

    {selectedTaskProject === project.id && (
      <div className="task-workspace">

        <h3>📋 Project Task Workspace</h3>

        {taskError && <p className="project-error">{taskError}</p>}

        {project.owner_id === currentStudent.id && (
          <form
            className="create-task-form"
            onSubmit={handleCreateTask}
          >
            <h4>Create New Task</h4>

            <input
              type="text"
              placeholder="Enter task title..."
              value={taskTitle}
              onChange={(event) => setTaskTitle(event.target.value)}
              maxLength={150}
              required
            />

            <textarea
              placeholder="Describe the task..."
              value={taskDescription}
              onChange={(event) => setTaskDescription(event.target.value)}
              rows={3}
            />
            <label htmlFor="taskDueDate">Due Date (optional)</label>
            <input
              id="taskDueDate"
              type="date"
              value={taskDueDate}
              onChange={(event) => setTaskDueDate(event.target.value)}
            />
            <select
  value={taskAssignedTo}
  onChange={(event) =>
    setTaskAssignedTo(
      event.target.value === '' ? '' : Number(event.target.value)
    )
  }
>
  <option value="">Assign to yourself / Unassigned</option>

  {applications
    .filter(
      (application) =>
        application.project_id === project.id &&
        application.status === 'Accepted'
    )
    .map((application) => {
      const student = teammates.find(
        (member) => member.id === application.student_id
      )

      return (
        <option
          key={application.id}
          value={application.student_id}
        >
          {student?.full_name || `Team Member #${application.student_id}`}
        </option>
      )
    })}
</select>


            <button
              type="submit"
              disabled={isCreatingTask || !taskTitle.trim()}
            >
              {isCreatingTask ? 'Creating...' : '+ Add Task'}
            </button>
          </form>
        )}

<div className="task-list-header">
  <h4>Project Tasks</h4>
  <div className="task-progress-summary">
  <div className="task-stat">
    <span>Total Tasks</span>
    <strong>{projectTasks.length}</strong>
  </div>

  <div className="task-stat">
    <span>To Do</span>
    <strong>
      {projectTasks.filter((task) => task.status === 'To Do').length}
    </strong>
  </div>

  <div className="task-stat">
    <span>In Progress</span>
    <strong>
      {projectTasks.filter((task) => task.status === 'In Progress').length}
    </strong>
  </div>

  <div className="task-stat">
    <span>Completed</span>
    <strong>
      {projectTasks.filter((task) => task.status === 'Completed').length}
    </strong>
  </div>
</div>

<div className="task-progress-bar">
  <div
    className="task-progress-fill"
    style={{
      width: `${
        projectTasks.length === 0
          ? 0
          : (projectTasks.filter((task) => task.status === 'Completed').length /
              projectTasks.length) * 100
      }%`,
    }}
  />
</div>

<p className="task-progress-label">
  {projectTasks.length === 0
    ? 'No tasks available'
    : `${Math.round(
        (projectTasks.filter((task) => task.status === 'Completed').length /
          projectTasks.length) * 100
      )}% completed`}
</p>

  <select
    value={taskStatusFilter}
    onChange={(event) => setTaskStatusFilter(event.target.value)}
  >
    <option value="All">All Tasks</option>
    <option value="To Do">To Do</option>
    <option value="In Progress">In Progress</option>
    <option value="Completed">Completed</option>
  </select>
  <select
    value={taskDeadlineFilter}
    onChange={(event) => setTaskDeadlineFilter(event.target.value)}
    aria-label="Filter tasks by deadline"
  >
    <option value="All">All Deadlines</option>
    <option value="Overdue">Overdue</option>
    <option value="Due Soon">Due in 7 Days</option>
    <option value="No Deadline">No Deadline</option>
  </select>
</div>

        {isLoadingTasks ? (
          <p>Loading tasks...</p>
        ) : projectTasks.length === 0 ? (
          <p>No tasks created yet.</p>
        ) : projectTasks.filter(
            (task) =>
              (taskStatusFilter === 'All' || task.status === taskStatusFilter) &&
              taskMatchesDeadlineFilter(task, taskDeadlineFilter)
          ).length === 0 ? (
          <p>No tasks match this status filter.</p>
        ) : (
          <div className="project-tasks-list">
            {projectTasks
              .filter(
                (task) =>
                  (taskStatusFilter === 'All' || task.status === taskStatusFilter) &&
                  taskMatchesDeadlineFilter(task, taskDeadlineFilter)
              )
              .map((task) => (
              <div className="project-task-card" key={task.id}>

                <h4>{task.title}</h4>
                <p className={`task-deadline ${getTaskDeadlineClass(task)}`}>
                  📅 {getTaskDeadlineLabel(task)}
                </p>
                <p className="task-assigned-member">
  Assigned to:{' '}
  {task.assigned_to_id
    ? teammates.find(
        (member) => member.id === task.assigned_to_id
      )?.full_name || `Student #${task.assigned_to_id}`
    : 'Unassigned'}
</p>
{project.owner_id === currentStudent.id && (
  <div className="task-reassignment">
    <label>Change Assignment:</label>

    <select
      value={task.assigned_to_id ?? ''}
      onChange={(event) =>
        handleUpdateTaskAssignment(
          task.id,
          event.target.value === ''
            ? null
            : Number(event.target.value)
        )
      }
    >
      <option value="">Unassigned</option>

      {applications
        .filter(
          (application) =>
            application.project_id === project.id &&
            application.status === 'Accepted'
        )
        .map((application) => {
          const student = teammates.find(
            (member) => member.id === application.student_id
          )

          return (
            <option
              key={application.id}
              value={application.student_id}
            >
              {student?.full_name || `Student #${application.student_id}`}
            </option>
          )
        })}
    </select>
  </div>
)}
                {task.description && (
                  <p>{task.description}</p>
                )}

                <div className="task-status-row">
                  <span>Status:</span>

                  <select
                    value={task.status}
                    onChange={(event) =>
                      handleUpdateTaskStatus(
                        task.id,
                        event.target.value
                      )
                    }
                  >
                    <option value="To Do">To Do</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                {renderTaskComments(task)}

              </div>
            ))}
          </div>
        )}

      </div>
    )}
  </div>
)}


                      {project.owner_id === currentStudent.id && (
                        <>
                          <div className="project-actions">
  <button className="create-project-btn" onClick={() => setEditingProject(project)}>
    ✏️ Edit Project
  </button>

  <button className="delete-project-btn" onClick={() => handleDeleteProject(project.id)}>
    🗑️ Delete Project
  </button>

  <button
    className="create-project-btn"
    onClick={() =>
      handleUpdateProjectStatus(
        project.id,
        project.status === "Open" ? "Closed" : "Open"
      )
    }
  >
    {project.status === "Open" ? "🔒 Close Project" : "🔓 Reopen Project"}
  </button>
</div>
                          <button className="create-project-btn" onClick={() => handleViewApplications(project.id)}>
                            View Applications
                          </button>
                        </>
                      )}

                      {selectedProjectId === project.id && (
                        <div className="applications-section">
                          <h3>Project Applicants 👥</h3>
                          {isLoadingApplications ? <p>Loading applications...</p> :
                            applications.filter((application) => application.project_id === project.id).length === 0
                              ? <p>No applications received yet.</p>
                              : applications
                                .filter((application) => application.project_id === project.id)
                                .map((application) => (
                                  <div className="application-card" key={application.id}>
                                    <h4>{application.student_name}</h4>
                                    <p>{application.student_college}</p>
                                    <p><strong>Message:</strong> {application.message || 'No message provided'}</p>
                                    <p><strong>Status:</strong> {application.status}</p>
                                    {application.status === 'Pending' && (
                                      <div>
                                        <button onClick={() => handleUpdateApplicationStatus(application.id, 'Accepted')}>Accept</button>
                                        <button onClick={() => handleUpdateApplicationStatus(application.id, 'Rejected')}>Reject</button>
                                      </div>
                                    )}
                                  </div>
                                ))}
                        </div>
                      )}

{project.owner_id !== currentStudent.id && (() => {
  const application = myApplications.find(
    (app) => app.project_id === project.id
  )

  if (application) {
    return (
      <span className={`status-badge ${application.status.toLowerCase()}`}>
        {application.status}
      </span>
    )
  }

  if (project.status === "Closed") {
    return (
      <button className="closed-project-btn" disabled>
        <Lock size={15} aria-hidden="true" /> Applications closed
      </button>
    )
  }

  return (
    <button
      className="create-project-btn"
      onClick={() => handleApplyToProject(project.id)}
    >
      Apply to join
    </button>
  )
})()}
                    </article>
                  ))}
              </div>

              {selectedProject && (
                <div className="project-details-overlay">
                  <div className="project-details-modal">
                    <button className="project-details-close" onClick={() => setSelectedProject(null)}>✕</button>
                    <span className="project-status">{selectedProject.status}</span>
                    <h2>{selectedProject.title}</h2>
                    <p>{selectedProject.description}</p>
                    <div className="project-details-info">
                      <h3>Required Skills</h3>
                      <div className="skill-tags">
                        {selectedProject.required_skills.split(',').map((skill) => (
                          <span key={skill.trim()}>{skill.trim()}</span>
                        ))}
                      </div>
                      <p>Project Owner: {selectedProject.owner_name}</p>
                      <p>College: {selectedProject.owner_college}</p>
                      <p>Created: {new Date(selectedProject.created_at).toLocaleDateString()}</p>
                    </div>
                    <button className="create-project-btn" onClick={() => setSelectedProject(null)}>Close Details</button>
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'Teammates' && (
            <section className="projects-page">
              <div className="projects-heading">
                <div>
                  <h1>Find teammates</h1>
                  <div className="project-search">
                    <Search size={18} />
                    <input
                      type="text"
                      placeholder="Search by name, college, skills..."
                      value={teammateSearch}
                      onChange={(event) => setTeammateSearch(event.target.value)}
                    />
                  </div>
                  <div className="teammate-filters">
  <select
    value={departmentFilter}
    onChange={(event) => setDepartmentFilter(event.target.value)}
  >
    <option value="">All Departments</option>
    {[...new Set(teammates.map(student => student.department).filter(Boolean))].sort().map(department => (
      <option key={department ?? 'unknown'} value={department ?? ''}>
  {department ?? 'Unknown'}
</option>
    ))}
  </select>

  <select
    value={yearFilter}
    onChange={(event) => setYearFilter(event.target.value)}
  >
    <option value="">All Years</option>
    <option value="1st Year">1st Year</option>
    <option value="2nd Year">2nd Year</option>
    <option value="3rd Year">3rd Year</option>
    <option value="4th Year">4th Year</option>
  </select>

  <input
    type="text"
    placeholder="Filter by skill (e.g. Python)"
    value={skillFilter}
    onChange={(event) => setSkillFilter(event.target.value)}
  />
</div>
                  <p>Meet students, connect and build amazing things together.</p>
                </div>
                <div className="project-count"><strong>{teammates.length}</strong><span>Students</span></div>
              </div>
              {isLoadingTeammates && <p>Loading students...</p>}
              {teammateError && <p className="project-error">{teammateError}</p>}
              {!isLoadingTeammates && !teammateError && teammates.length === 0 && (
                <div className="dashboard-placeholder">
                  <div className="feature-icon">👥</div><h2>No other students yet</h2>
                  <p>Invite your classmates to join SkillBridge!</p>
                </div>
              )}
              <div className="projects-grid">
              {teammates
  .filter((student) => {
    const matchesSearch =
      `${student.full_name} ${student.college} ${student.department || ''} ${student.skills || ''} ${student.interests || ''}`
        .toLowerCase()
        .includes(teammateSearch.toLowerCase());

    const matchesDepartment =
      !departmentFilter || student.department === departmentFilter;

    const matchesYear =
      !yearFilter || student.year_of_study === yearFilter;

    const matchesSkill =
      !skillFilter ||
      (student.skills || '').toLowerCase().includes(skillFilter.toLowerCase());

    return matchesSearch && matchesDepartment && matchesYear && matchesSkill;
  })
  .map((student) => (
                    <article className="teammate-card" key={student.id}>
                      <div className="teammate-avatar">{student.full_name.charAt(0).toUpperCase()}</div>
                      <h2>{student.full_name}</h2>
                      <p className="teammate-college">🎓 {student.college}</p>
                      {student.department && <p className="teammate-detail">📚 {student.department}</p>}
                      {student.year_of_study && <p className="teammate-detail">🎓 {student.year_of_study}</p>}
                      <div className="teammate-profile-section">
                        <h3>Skills</h3>
                        <div className="skill-tags">
                          {student.skills
                            ? student.skills.split(',').map((skill, index) => (
                              <span className="skill-tag" key={index}>{skill.trim()}</span>
                            ))
                            : <span className="teammate-muted">Not added yet</span>}
                        </div>
                      </div>
                      <div className="teammate-profile-section">
                        <h3>Interests</h3>
                        <p className="teammate-detail">{student.interests || 'Not added yet'}</p>
                      </div>
                      {student.portfolio_url && (
                        <a className="teammate-portfolio" href={student.portfolio_url} target="_blank" rel="noopener noreferrer">
                          View Portfolio ↗
                        </a>
                      )}
                      <button
                        className="view-teammate-btn"
                        onClick={() => setSelectedTeammate(student)}
                      >
                        View Full Profile →
                      </button>
                      {(() => {
                        const isConnected = myConnections.some((person) => person.id === student.id)
                        const hasSentRequest = sentRequests.some(
                          (request) => request.receiver_id === student.id && request.status === 'Pending'
                        )
                        const hasReceivedRequest = receivedRequests.some(
                          (request) => request.sender_id === student.id && request.status === 'Pending'
                        )

                        if (isConnected) {
                          return <button className="create-project-btn" disabled>✓ Connected</button>
                        }
                        if (hasSentRequest) {
                          return <button className="create-project-btn" disabled>Request Sent</button>
                        }
                        if (hasReceivedRequest) {
                          return <button className="create-project-btn" onClick={() => setActiveTab('Connections')}>Respond to Request</button>
                        }
                        return (
                          <button
                            className="create-project-btn"
                            disabled={connectionLoading}
                            onClick={() => handleConnect(student.id)}
                          >
                            {connectionLoading ? 'Sending...' : '🤝 Connect'}
                          </button>
                        )
                      })()}
                      <div className="teammate-card-footer"><span>SkillBridge Student</span><span>#{student.id}</span></div>
                    </article>
                  ))}
              </div>
              {selectedTeammate && (
  <div className="profile-modal-overlay"
    onClick={() => setSelectedTeammate(null)}
  >
    <div
      className="profile-modal"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        className="profile-modal-close"
        onClick={() => setSelectedTeammate(null)}
      >
        ✕
      </button>

      <div className="teammate-avatar">
        {selectedTeammate.full_name.charAt(0).toUpperCase()}
      </div>

      <h2>{selectedTeammate.full_name}</h2>
      <p>{selectedTeammate.college}</p>

      <div className="profile-modal-details">
        <p><strong>Department:</strong> {selectedTeammate.department || 'Not added'}</p>
        <p><strong>Year:</strong> {selectedTeammate.year_of_study || 'Not added'}</p>

        <h3>Skills</h3>
        <div className="profile-tags">
          {selectedTeammate.skills
            ? selectedTeammate.skills.split(',').filter(skill => skill.trim()).map((skill, index) => (
                <span key={index}>{skill.trim()}</span>
              ))
            : <p>Not added yet</p>}
        </div>

        <h3>Interests</h3>
        <p>{selectedTeammate.interests || 'Not added yet'}</p>

        {selectedTeammate.portfolio_url && (
          <a
            href={selectedTeammate.portfolio_url}
            target="_blank"
            rel="noopener noreferrer"
            className="profile-portfolio-link"
          >
            Visit Portfolio ↗
          </a>
        )}
      </div>
    </div>
  </div>
)}
            </section>
          )}

          {activeTab === 'Connections' && (
            <section className="projects-page">
              <div className="projects-heading">
                <div>
                  <h1>My connections</h1>
                  <p>Manage requests and see the students you have connected with.</p>
                </div>
                <div className="project-count">
                  <strong>{myConnections.length}</strong>
                  <span>Connections</span>
                </div>
              </div>

              <div className="my-applications-section">
                <h2>Received Requests ({receivedRequests.length})</h2>
                {receivedRequests.length === 0 ? (
                  <p>You don't have any pending connection requests.</p>
                ) : (
                  <div className="applications-grid">
                    {receivedRequests.map((request) => {
                      const sender = teammates.find((student) => student.id === request.sender_id)
                      return (
                        <div className="application-card" key={request.id}>
                          <h3>{sender?.full_name || `Student #${request.sender_id}`}</h3>
                          <p>{sender?.college || 'SkillBridge student'}</p>
                          <p><strong>Status:</strong> Pending</p>
                          <div className="project-actions">
                            <button
                              className="create-project-btn"
                              onClick={() => handleConnectionResponse(request.id, 'Accepted')}
                            >Accept</button>
                            <button
                              className="delete-project-btn"
                              onClick={() => handleConnectionResponse(request.id, 'Rejected')}
                            >Reject</button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="my-applications-section">
                <h2>Sent Requests ({sentRequests.filter((request) => request.status === 'Pending').length})</h2>
                {sentRequests.filter((request) => request.status === 'Pending').length === 0 ? (
                  <p>You haven't sent any pending requests.</p>
                ) : (
                  <div className="applications-grid">
                    {sentRequests.filter((request) => request.status === 'Pending').map((request) => {
                      const receiver = teammates.find((student) => student.id === request.receiver_id)
                      return (
                        <div className="application-card" key={request.id}>
                          <h3>{receiver?.full_name || `Student #${request.receiver_id}`}</h3>
                          <p>{receiver?.college || 'SkillBridge student'}</p>
                          <p><strong>Status:</strong> Pending</p>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="my-applications-section">
                <h2>Accepted Connections ({myConnections.length})</h2>
                {myConnections.length === 0 ? (
                  <p>You haven't connected with anyone yet. Visit Teammates to send a request.</p>
                ) : (
                  <div className="projects-grid">
                    {myConnections.map((student) => (
                      <article className="teammate-card" key={student.id}>
                        <div className="teammate-avatar">{student.full_name.charAt(0).toUpperCase()}</div>
                        <h2>{student.full_name}</h2>
                        <p className="teammate-college">🎓 {student.college}</p>
                        {student.department && <p className="teammate-detail">📚 {student.department}</p>}
                        {student.skills && <p className="teammate-detail"><strong>Skills:</strong> {student.skills}</p>}
                        {student.portfolio_url && (
                          <a className="teammate-portfolio" href={student.portfolio_url} target="_blank" rel="noopener noreferrer">
                            View Portfolio ↗
                          </a>
                        )}
                        <span className="status-badge accepted">✓ Connected</span>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === 'Messages' && (
            <section className="messages-page">
              <div className="projects-heading">
                <div>
                  <h1>Messages</h1>
                  <p>Chat privately with students you are connected with.</p>
                </div>
                <div className="project-count">
                  <strong>{unreadMessagesCount}</strong>
                  <span>Unread messages</span>
                </div>
              </div>

              <div className="chat-layout">
                <aside className="chat-contacts">
                  <h2>Your connections</h2>
                  {myConnections.length === 0 ? (
                    <p className="chat-empty">You don't have any connections yet. Connect with students first.</p>
                  ) : (
                    [...myConnections]
                      .sort((a, b) => {
                        const aDate = conversationSummaries[a.id]?.lastMessage?.created_at
                        const bDate = conversationSummaries[b.id]?.lastMessage?.created_at
                        return (bDate ? new Date(bDate).getTime() : 0) - (aDate ? new Date(aDate).getTime() : 0)
                      })
                      .map((student) => {
                        const summary = conversationSummaries[student.id]
                        const lastMessage = summary?.lastMessage
                        const preview = lastMessage
                          ? `${lastMessage.sender_id === currentStudent.id ? 'You: ' : ''}${lastMessage.content}`
                          : (student.department || student.college)
                        const messageTime = lastMessage?.created_at
                          ? new Date(lastMessage.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : ''

                        return (
                          <button
                            type="button"
                            key={student.id}
                            className={`chat-contact ${activeChatStudent?.id === student.id ? 'active' : ''}`}
                            onClick={() => setActiveChatStudent(student)}
                          >
                            <span className="chat-contact-avatar">{student.full_name.charAt(0).toUpperCase()}</span>
                            <span className="chat-contact-info">
                              <span className="chat-contact-topline">
                                <strong>{student.full_name}</strong>
                                {messageTime && <small className="chat-contact-time">{messageTime}</small>}
                              </span>
                              <span className="chat-contact-bottomline">
                                <small className="chat-contact-preview">{preview}</small>
                                {summary?.unreadCount ? (
                                  <span className="chat-unread-badge">
                                    {summary.unreadCount > 99 ? '99+' : summary.unreadCount}
                                  </span>
                                ) : null}
                              </span>
                            </span>
                            {activeChatStudent?.id === student.id && <span className="chat-active-dot" />}
                          </button>
                        )
                      })
                  )}
                </aside>

                <div className="chat-conversation">
                  {!activeChatStudent ? (
                    <div className="chat-placeholder">
                      <div className="chat-placeholder-icon">💬</div>
                      <h2>Select a conversation</h2>
                      <p>Choose one of your accepted connections to start chatting.</p>
                    </div>
                  ) : (
                    <>
                      <div className="chat-header">
                        <span className="chat-contact-avatar">{activeChatStudent.full_name.charAt(0).toUpperCase()}</span>
                        <div>
                          <strong>{activeChatStudent.full_name}</strong>
                          <small>{activeChatStudent.college}</small>
                        </div>
                      </div>

                      <div className="chat-message-list">
                        {isLoadingChat && chatMessages.length === 0 ? (
                          <p className="chat-empty">Loading conversation...</p>
                        ) : chatMessages.length === 0 ? (
                          <p className="chat-empty">No messages yet. Say hello!</p>
                        ) : (
                          chatMessages.map((chatMessage) => {
                            const isMine = chatMessage.sender_id === currentStudent.id
                            return (
                              <div className={`chat-message-row ${isMine ? 'mine' : 'theirs'}`} key={chatMessage.id}>
                                <div className={`chat-message-bubble ${isMine ? 'mine' : 'theirs'}`}>
                                  <p>{chatMessage.content}</p>
                                  <small>
                                    {chatMessage.created_at
                                      ? new Date(chatMessage.created_at).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })
                                      : ''}
                                    {isMine && <span> · {chatMessage.is_read ? 'Read' : 'Sent'}</span>}
                                  </small>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>

                      {chatError && <p className="chat-error">{chatError}</p>}
                      <form className="chat-compose" onSubmit={handleSendMessage}>
                        <input
                          type="text"
                          value={messageDraft}
                          onChange={(event) => setMessageDraft(event.target.value)}
                          placeholder={`Message ${activeChatStudent.full_name}...`}
                          maxLength={2000}
                        />
                        <button type="submit" disabled={!messageDraft.trim() || isSendingMessage}>
                          {isSendingMessage ? 'Sending...' : 'Send ➤'}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeTab === 'My Work' && (
            <section className="projects-page">
              <div className="projects-heading">
                <div>
                  <h1>My work</h1>
                  <p>Manage and showcase the projects you've created.</p>
                  <div className="my-assigned-tasks">
  <h2>My assigned tasks</h2>
  <p>Tasks assigned to you across different projects.</p>

  {isLoadingAssignedTasks ? (
    <p>Loading assigned tasks...</p>
  ) : assignedTasksError ? (
    <p className="project-error">{assignedTasksError}</p>
  ) : assignedTasks.length === 0 ? (
    <p>No tasks have been assigned to you yet.</p>
  ) : (
    <div className="project-tasks-list">
      {assignedTasks.map((task) => (
        <div className="project-task-card" key={task.id}>
          <h3>{task.title}</h3>
          <p className={`task-deadline ${getTaskDeadlineClass(task)}`}>
            📅 {getTaskDeadlineLabel(task)}
          </p>

          <p>
            Project:{' '}
            {projects.find((project) => project.id === task.project_id)?.title
              || `Project #${task.project_id}`}
          </p>

          {task.description && <p>{task.description}</p>}

          <div className="task-status-row">
            <span>Status:</span>

            <select
              value={task.status}
              onChange={(event) =>
                handleUpdateTaskStatus(task.id, event.target.value)
              }
            >
              <option value="To Do">To Do</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
          {renderTaskComments(task)}
        </div>
      ))}
    </div>
  )}
</div>
                </div>
                <div className="project-count"><strong>{myProjects.length}</strong><span>My Projects</span></div>
              </div>
              {isLoadingMyProjects && <p>Loading your projects...</p>}
              {myProjectsError && <p className="project-error">{myProjectsError}</p>}
              {!isLoadingMyProjects && myProjects.length === 0 && (
                <div className="dashboard-placeholder">
                  <div className="feature-icon">🚀</div><h2>Your workspace is waiting!</h2>
                  <p>You haven't created any projects yet.</p>
                  <button onClick={() => setActiveTab('Projects')}>Explore Projects →</button>
                </div>
              )}
              <div className="projects-grid">
                {myProjects.map((project) => (
                  <article className="project-card" key={project.id}>
                    <div className="project-card-top">
                      <span className="project-status">{project.status}</span>
                      <span className="project-id">PROJECT #{project.id}</span>
                    </div>
                    <h2>{project.title}</h2>
                    <p className="project-description">{project.description}</p>
                    <div className="project-skills">
                      <strong>Skills Used / Required</strong>
                      <div className="skill-tags">
                        {project.required_skills.split(',').map((skill) => (
                          <span key={skill.trim()}>{skill.trim()}</span>
                        ))}
                      </div>
                    </div>
                    <div className="project-card-footer">
                      <span>👤 Created by you</span>
                      <span>📅 {new Date(project.created_at).toLocaleDateString()}</span>
                    </div>
                    <div className="my-project-actions">
                      <button className="edit-project-btn" onClick={() => setEditingProject(project)}>
                        ✏️ Edit Project
                      </button>
                      <button className="delete-project-btn" onClick={() => handleDeleteProject(project.id)}>
                        🗑️ Delete Project
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'Profile' && (
            <section className="projects-page">
              <div className="projects-heading">
                <div>
                  <h1>My profile</h1>
                  <p>Showcase your skills and let others discover you.</p>
                </div>
              </div>
              <div className="profile-completion">
  <div className="profile-completion-heading">
    <h3>Profile Completion</h3>
    <span>{profileCompletion}%</span>
  </div>

  <div className="profile-progress-track">
    <div
      className="profile-progress-fill"
      style={{ width: `${profileCompletion}%` }}
    ></div>
  </div>

  <p>
    {profileCompletion === 100
      ? 'Your profile is complete! Great job!'
      : 'Complete your profile to help other students discover you.'}
  </p>
</div>
              {/* Profile Preview */}
<div className="profile-preview">
  <div className="profile-preview-heading">
    <h2>Profile preview</h2>
    <span>How others see you</span>
  </div>

  <div className="profile-preview-user">
    <div className="teammate-avatar">
      {currentStudent.full_name.charAt(0).toUpperCase()}
    </div>

    <div>
      <h3>{currentStudent.full_name}</h3>
      <p>{currentStudent.college}</p>
      <p>{currentStudent.department || 'Department not added'}</p>
      <p>{currentStudent.year_of_study || 'Year not added'}</p>
    </div>
  </div>

  <div className="profile-preview-section">
    <h4>Skills</h4>
    <div className="profile-tags">
      {currentStudent.skills
        ? currentStudent.skills.split(',').filter(skill => skill.trim()).map((skill, index) => (
            <span key={index}>{skill.trim()}</span>
          ))
        : <p>No skills added yet.</p>}
    </div>
  </div>

  <div className="profile-preview-section">
    <h4>Interests</h4>
    <div className="profile-tags">
      {currentStudent.interests
        ? currentStudent.interests.split(',').filter(interest => interest.trim()).map((interest, index) => (
            <span key={index}>{interest.trim()}</span>
          ))
        : <p>No interests added yet.</p>}
    </div>
  </div>

  {currentStudent.portfolio_url && (
    <a
      href={currentStudent.portfolio_url}
      target="_blank"
      rel="noopener noreferrer"
      className="profile-portfolio-link"
    >
      View GitHub / Portfolio ↗
    </a>
  )}
</div>
              <form className="profile-form" onSubmit={handleUpdateProfile}>
                <div className="profile-basic-info">
                  <div className="teammate-avatar">{currentStudent.full_name.charAt(0).toUpperCase()}</div>
                  <div><h2>{currentStudent.full_name}</h2><p>{currentStudent.college}</p><p>{currentStudent.email}</p></div>
                </div>
                <div className="profile-form-grid">
                  <div className="form-group">
                    <label>Department</label>
                    <input name="department" placeholder="e.g. Computer Science" defaultValue={currentStudent.department || ''} />
                  </div>
                  <div className="form-group">
                    <label>Year of Study</label>
                    <select name="year_of_study" defaultValue={currentStudent.year_of_study || ''}>
                      <option value="">Select year</option>
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                    </select>
                  </div>
                  <div className="form-group full-width">
                    <label>Skills</label>
                    <textarea name="skills" placeholder="e.g. Python, C++, React, SQL" defaultValue={currentStudent.skills || ''} />
                  </div>
                  <div className="form-group full-width">
                    <label>Interests</label>
                    <textarea name="interests" placeholder="e.g. Artificial Intelligence, Web Development" defaultValue={currentStudent.interests || ''} />
                  </div>
                  <div className="form-group full-width">
                    <label>Portfolio / GitHub URL</label>
                    <input name="portfolio_url" type="url" placeholder="https://github.com/yourusername" defaultValue={currentStudent.portfolio_url || ''} />
                  </div>
                </div>
                <button type="submit" className="create-project-btn">Save Profile</button>
              </form>
            </section>
          )}

          {/* Keep the edit modal outside the tab sections so it works from Projects and My Work. */}
          {editingProject && (
            <div className="project-details-overlay">
              <div className="project-details-modal">
                <button className="project-details-close" onClick={() => setEditingProject(null)}>✕</button>
                <h2>Edit Your Project ✏️</h2>
                <form
                  className="create-project-form"
                  onSubmit={(event) => handleUpdateProject(event, editingProject.id)}
                >
                  <label>Project Title</label>
                  <input name="title" defaultValue={editingProject.title} minLength={3} maxLength={150} required />
                  <label>Project Description</label>
                  <textarea name="description" defaultValue={editingProject.description} minLength={10} rows={4} required />
                  <label>Required Skills</label>
                  <input name="required_skills" defaultValue={editingProject.required_skills} minLength={2} maxLength={300} required />
                  <button type="submit" className="submit-project-button">Save Changes</button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    )
  }

  return (
    <>
      <Landing onLogin={() => openAuth('login')} onSignup={() => openAuth('signup')} />
      {authMode && (
        <AuthPanel
          mode={authMode}
          message={message}
          isSubmitting={isSubmitting}
          onSubmit={handleSubmit}
          onClose={() => setAuthMode(null)}
          onSwitch={openAuth}
        />
      )}
    </>
  )
}

export default App