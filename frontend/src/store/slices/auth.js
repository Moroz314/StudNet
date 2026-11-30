import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { authAPI, clearAuthSession } from '../../services/api';
import { websocketService } from '../../services/websocket';

export const fetchAuth = createAsyncThunk(
  'auth/fetchAuth',
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await authAPI.login(credentials);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const initialToken = localStorage.getItem('token') || localStorage.getItem('access_token');

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    token: initialToken,
    isAuth: !!initialToken,
    isLoading: false,
    error: null,
  },
  reducers: {
    setAuthToken: (state, action) => {
      const token = typeof action.payload === 'string' ? action.payload : action.payload?.token;
      const userId = typeof action.payload === 'object' ? action.payload?.user_id : null;
      state.token = token || null;
      state.isAuth = !!token;
      if (userId) state.user = { user_id: userId };
      if (token) {
        localStorage.setItem('token', token);
        localStorage.setItem('access_token', token);
      }
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.isAuth = false;
      state.error = null;
      websocketService.disconnect();
      clearAuthSession();
    },
    clearError: (state) => {
      state.error = null;
    },
    setAuth: (state) => {
      const tok = localStorage.getItem('token') || localStorage.getItem('access_token');
      state.token = tok;
      state.isAuth = !!tok;
    },
    initWebSocket: () => {},
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAuth.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAuth.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isAuth = true;
        state.token = action.payload.access_token;
        state.user = { user_id: action.payload.user_id };
        localStorage.setItem('token', action.payload.access_token);
        localStorage.setItem('access_token', action.payload.access_token);
      })
      .addCase(fetchAuth.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      });
  },
});

export const { logout, clearError, setAuth, setAuthToken, initWebSocket } = authSlice.actions;

export const selectIsAuth = (state) => state?.auth?.isAuth ?? false;
export const selectUser = (state) => state?.auth?.user ?? null;
export const selectUserId = (state) => state?.auth?.user?.user_id ?? null;
export const selectToken = (state) => state?.auth?.token ?? null;
export const selectAuthLoading = (state) => state?.auth?.isLoading ?? false;
export const selectAuthError = (state) => state?.auth?.error ?? null;

export default authSlice.reducer;
