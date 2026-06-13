import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ErrorMessage, Spinner } from '../../components/common';
import './LoginPage.css';

export function LoginPage() {
  const { login, register } = useAuth();
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim()) {
      setError("Введіть ім'я користувача");
      return;
    }
    if (!password.trim()) {
      setError('Введіть пароль');
      return;
    }

    setLoading(true);
    try {
      if (isRegisterMode) {
        await register({ username: username.trim(), password });
      } else {
        await login({ username: username.trim(), password });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка авторизації');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">БПЛА Маршрутизація</h1>
        <p className="login-subtitle">
          {isRegisterMode ? 'Створення нового облікового запису' : 'Вхід до системи'}
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="username">Ім'я користувача</label>
            <input
              id="username"
              className="input-field"
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Введіть ім'я"
              autoComplete="username"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password">Пароль</label>
            <input
              id="password"
              className="input-field"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Введіть пароль"
              autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
            />
          </div>

          {error && <ErrorMessage message={error} />}

          <div className="login-actions">
            {loading ? (
              <Spinner />
            ) : (
              <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                {isRegisterMode ? 'Зареєструватися' : 'Увійти'}
              </button>
            )}
          </div>

          <div className="login-toggle">
            {isRegisterMode ? (
              <>Вже є акаунт?{' '}<button type="button" onClick={() => setIsRegisterMode(false)}>Увійти</button></>
            ) : (
              <>Немає акаунту?{' '}<button type="button" onClick={() => setIsRegisterMode(true)}>Зареєструватися</button></>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}


