import {useCallback} from 'react';
import {useNavigate} from 'react-router-dom';
import {useAuth} from '../../auth/useAuth';
import {
  INTENT_LABELS,
  resolveIntentDestination,
  type PublicIntentKey,
} from './routing';

/**
 * Handles navigation when a visitor clicks a Training Program or Service card.
 * - Authenticated users go directly to the matching in-app page for their role.
 * - Unauthenticated visitors go to /login with the selected intent preserved.
 */
export function useIntentNavigation() {
  const {isAuthenticated, user} = useAuth();
  const navigate = useNavigate();

  return useCallback(
    (intent: PublicIntentKey) => {
      if (isAuthenticated && user) {
        navigate(resolveIntentDestination(intent, user.role));
        return;
      }

      const meta = INTENT_LABELS[intent];
      navigate(`/login?intent=${encodeURIComponent(intent)}`, {
        state: {
          intent,
          intentLabel: meta.label,
        },
      });
    },
    [isAuthenticated, user, navigate],
  );
}
