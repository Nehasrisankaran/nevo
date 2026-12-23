import { create } from 'zustand';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface ToastNotification {
  id: string;
  type: NotificationType;
  title?: string;
  message: string;
  duration?: number;
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'warning' | 'danger' | 'info';
}

interface NotificationState {
  toasts: ToastNotification[];
  confirmDialog: {
    options: ConfirmDialogOptions;
    resolve: (value: boolean) => void;
  } | null;
  addToast: (toast: Omit<ToastNotification, 'id'>) => string;
  removeToast: (id: string) => void;
  showConfirm: (options: ConfirmDialogOptions) => Promise<boolean>;
  closeConfirm: (result: boolean) => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  toasts: [],
  confirmDialog: null,

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newToast: ToastNotification = {
      ...toast,
      id,
      duration: toast.duration ?? 4500,
    };

    set((state) => ({
      toasts: [...state.toasts, newToast],
    }));

    if (newToast.duration && newToast.duration > 0) {
      setTimeout(() => {
        get().removeToast(id);
      }, newToast.duration);
    }

    return id;
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  showConfirm: (options) => {
    return new Promise<boolean>((resolve) => {
      set({
        confirmDialog: {
          options,
          resolve,
        },
      });
    });
  },

  closeConfirm: (result) => {
    const dialog = get().confirmDialog;
    if (dialog) {
      dialog.resolve(result);
      set({ confirmDialog: null });
    }
  },
}));

// Convenience helper methods
export const toast = {
  success: (message: string, title?: string, duration?: number) => {
    return useNotificationStore.getState().addToast({ type: 'success', message, title, duration });
  },
  error: (message: string, title?: string, duration?: number) => {
    return useNotificationStore.getState().addToast({ type: 'error', message, title, duration });
  },
  warning: (message: string, title?: string, duration?: number) => {
    return useNotificationStore.getState().addToast({ type: 'warning', message, title, duration });
  },
  info: (message: string, title?: string, duration?: number) => {
    return useNotificationStore.getState().addToast({ type: 'info', message, title, duration });
  },
};

export const confirmDialog = (options: ConfirmDialogOptions | string): Promise<boolean> => {
  if (typeof options === 'string') {
    return useNotificationStore.getState().showConfirm({
      title: 'Confirm Action',
      message: options,
      confirmText: 'Confirm',
      cancelText: 'Cancel',
      type: 'warning',
    });
  }
  return useNotificationStore.getState().showConfirm(options);
};

export function useNotification() {
  const { toasts, confirmDialog: currentConfirm, removeToast, closeConfirm } = useNotificationStore();
  return {
    toasts,
    confirmDialog: currentConfirm,
    removeToast,
    closeConfirm,
    toast,
    confirm: confirmDialog,
  };
}
