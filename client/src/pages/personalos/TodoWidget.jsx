import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../../api.js';

export default function TodoWidget() {
  const [todos, setTodos] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const dragItem = useRef(null);
  const dragOver = useRef(null);

  useEffect(() => {
    api.getTodos()
      .then(setTodos)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function handleAdd(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    // Optimistic add
    const tempId = `temp-${Date.now()}`;
    const tempTodo = { id: tempId, text, done: false, position: todos.length + 1 };
    setTodos(prev => [...prev, tempTodo]);
    setInput('');

    api.addTodo(text)
      .then(saved => {
        setTodos(prev => prev.map(t => t.id === tempId ? saved : t));
      })
      .catch(() => {
        setTodos(prev => prev.filter(t => t.id !== tempId));
      });
  }

  function handleComplete(id) {
    setTodos(prev => prev.filter(t => t.id !== id));
    api.completeTodo(id).catch(() => {
      // Reload on failure
      api.getTodos().then(setTodos).catch(() => {});
    });
  }

  const handleDragStart = useCallback((idx) => {
    dragItem.current = idx;
  }, []);

  const handleDragEnter = useCallback((idx) => {
    dragOver.current = idx;
  }, []);

  const handleDragEnd = useCallback(() => {
    if (dragItem.current === null || dragOver.current === null) return;
    const from = dragItem.current;
    const to = dragOver.current;
    if (from === to) { dragItem.current = null; dragOver.current = null; return; }

    setTodos(prev => {
      const reordered = [...prev];
      const [item] = reordered.splice(from, 1);
      reordered.splice(to, 0, item);

      // Persist new order
      const order = reordered.map((t, i) => ({ id: t.id, position: i }));
      api.reorderTodos(order).catch(() => {});

      return reordered;
    });

    dragItem.current = null;
    dragOver.current = null;
  }, []);

  if (loading) {
    return <div className="todo-widget"><p className="todo-empty">Loading…</p></div>;
  }

  return (
    <div className="todo-widget">
      <form className="todo-input-row" onSubmit={handleAdd}>
        <input
          className="todo-input"
          type="text"
          placeholder="Add a to-do…"
          value={input}
          onChange={e => setInput(e.target.value)}
        />
        <button className="todo-add-btn" type="submit">+</button>
      </form>

      {todos.length === 0 && (
        <p className="todo-empty">No to-dos yet.</p>
      )}

      <ul className="todo-list">
        {todos.map((todo, i) => (
          <li
            key={todo.id}
            className="todo-item"
            draggable
            onDragStart={() => handleDragStart(i)}
            onDragEnter={() => handleDragEnter(i)}
            onDragEnd={handleDragEnd}
            onDragOver={e => e.preventDefault()}
          >
            <button
              className="todo-check"
              onClick={() => handleComplete(todo.id)}
              title="Mark complete"
            >
              <span className="todo-check-circle" />
            </button>
            <span className="todo-text">{todo.text}</span>
            <span className="todo-drag-handle" title="Drag to reorder">⠿</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
