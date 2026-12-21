import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import Button from '../../components/common/Button/Button';
import Input from '../../components/common/Input/Input';
import PasswordInput from '../../components/common/PasswordInput/PasswordInput';
import { translateErrorMessage } from '../../utils/errorMessages';
import styles from './LoginPage.module.css';

const LoginPage = () => {
    const navigate = useNavigate();
    const { login } = useAuth();
    const { t } = useLanguage();
    const { theme } = useTheme();
    const [email, setEmail] = useState('');
    const [emailError, setEmailError] = useState('');
    const [password, setPassword] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const logoSrc = theme === 'dark' ? '/assets/images/logo.png' : '/assets/images/logo_t.png';

    const validateEmail = (value) => {
        if (!value) return t('emailRequired');
        if (value.length > 100) return t('emailMaxLength');
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value)) return t('emailInvalid');
        return '';
    };

    const validatePassword = (value) => {
        if (!value) return t('errPasswordRequired');
        if (value.length > 100) return t('passwordMaxLength');
        return '';
    };

    const handleEmailChange = (e) => {
        const value = e.target.value;
        setEmail(value);
        setEmailError(validateEmail(value));
        if (error) setError('');
    };

    const handlePasswordChange = (e) => {
        const value = e.target.value;
        setPassword(value);
        setPasswordError(validatePassword(value));
        if (error) setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const emailValidationError = validateEmail(email);
        const passwordValidationError = validatePassword(password);
        setEmailError(emailValidationError);
        setPasswordError(passwordValidationError);
        if (emailValidationError || passwordValidationError) return;
        setLoading(true);
        setError('');

        try {
            await login(email.trim().toLowerCase(), password);
            navigate('/');
        } catch (err) {
            let errorMessage = t('invalidCredentials');
            if (err.message) {
                errorMessage = translateErrorMessage(err.message, t);
            }
            setError(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className={styles.loginPage}>
            <div className={styles.container}>
                <div className={styles.loginCard}>
                    <div className={styles.header}>
                        <img src={logoSrc} alt="Volley Hub" className={styles.logo} />
                        <h1 className={styles.title}>{t('loginTitle')}</h1>
                        <p className={styles.subtitle}>{t('welcomeBack')}</p>
                    </div>

                    <form onSubmit={handleSubmit} className={styles.form}>
                        {error && <div className={styles.errorMessage}>{error}</div>}

                        <Input
                            label={t('email')}
                            type="text"
                            inputMode="email"
                            autoComplete="email"
                            spellCheck={false}
                            placeholder="example@mail.com"
                            value={email}
                            error={emailError}
                            onChange={handleEmailChange}
                        />

                        <PasswordInput
                            label={t('password')}
                            value={password}
                            error={passwordError}
                            onChange={handlePasswordChange}
                            required
                        />

                        <Button type="submit" fullWidth size="large" loading={loading}>
                            {t('login')}
                        </Button>
                    </form>

                    <div className={styles.footer}>
                        <p className={styles.registerLink}>
                            {t('noAccount')} <a href="/register">{t('registerLink')}</a>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;