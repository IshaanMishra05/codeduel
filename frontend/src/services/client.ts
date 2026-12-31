import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'

const client = axios.create({
  timeout: 10000,
  withCredentials: true,
  headers: { 'X-CodeDuel-Client': '1' },
  baseURL: API_BASE_URL,
})

export default client
