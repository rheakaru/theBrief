import { getToken, setToken } from './auth.js';

const BASE = '/api';

async function req(method, path, body) {
  const token = getToken();
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Network error' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  googleSignIn: (credential) => req('POST', '/auth/google', { credential }),
  refresh: (jwt) => req('POST', '/auth/refresh', { jwt }),

  getProfile: () => req('GET', '/user/profile'),
  updateLocation: (city, state, country) => req('PUT', '/user/location', { city, state, country }),
  getInterests: () => req('GET', '/user/interests'),
  addInterest: (topic, display_label, position) => req('POST', '/user/interests', { topic, display_label, position }),
  deleteInterest: (position) => req('DELETE', `/user/interests/${position}`),

  getStories: (cat, location) => req('GET', `/stories?cat=${cat}&location=${encodeURIComponent(location)}`),
  getSources: (q) => req('GET', `/stories/sources?q=${encodeURIComponent(q)}`),
  followStory: (storyKey, lead, paragraph) => req('POST', '/stories/follow', { storyKey, lead, paragraph }),
  searchStoryToFollow: (text) => req('POST', '/stories/search-follow', { text }),
  unfollowStory: (id) => req('DELETE', `/stories/follow/${id}`),
  getFollowing: () => req('GET', '/stories/following'),
  getFollowingUpdates: (followId) => req('GET', `/stories/following/${followId}/updates`),
  getContext: (key, label) => req('GET', `/context?key=${encodeURIComponent(key)}&label=${encodeURIComponent(label)}`),

  postNote: (storyKey, text, noteType) => req('POST', '/notes', { storyKey, text, noteType }),
  getNotes: (storyKey) => req('GET', `/notes/${encodeURIComponent(storyKey)}`),

  learnConcept: (conceptKey, label, short, long) => req('POST', '/learned', { conceptKey, label, short, long }),
  getLearnedToday: () => req('GET', '/learned/today'),

  // Todos
  getTodos: () => req('GET', '/todos'),
  addTodo: (text) => req('POST', '/todos', { text }),
  completeTodo: (id) => req('PUT', `/todos/${id}/done`),
  reorderTodos: (order) => req('PUT', '/todos/reorder', { order }),

  // Reading
  getReadingLog: (days) => req('GET', `/reading?days=${days || 120}`),
  logReading: (book, pages) => req('POST', '/reading', { book, pages }),

  // Workout
  getWorkoutLog: (days) => req('GET', `/workout?days=${days || 120}`),
  logWorkout: (exercises) => req('POST', '/workout', { exercises }),

  // Check-ins
  addCheckin: (text) => req('POST', '/user/checkins', { text }),
  getCheckins: () => req('GET', '/user/checkins'),

  // Writing ideas
  addWritingIdea: (text) => req('POST', '/user/writing-ideas', { text }),
  getWritingIdeas: () => req('GET', '/user/writing-ideas'),
  deleteWritingIdea: (id) => req('DELETE', `/user/writing-ideas/${id}`),
};
