import { initializeApp } from 'firebase/app';
import { getAnalytics, logEvent } from 'firebase/analytics';

const firebaseConfig = {
  projectId: 'the-b-590d2',
  appId: '1:77013680280:web:c0bed471d67ea3813910ed',
  storageBucket: 'the-b-590d2.firebasestorage.app',
  apiKey: 'AIzaSyDzeohCsouQZu5fXwp2uyIF85meluSqShk',
  authDomain: 'the-b-590d2.firebaseapp.com',
  messagingSenderId: '77013680280',
  measurementId: 'G-GEQZBWYQLC',
};

const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

export function trackEvent(name, params = {}) {
  logEvent(analytics, name, params);
}
