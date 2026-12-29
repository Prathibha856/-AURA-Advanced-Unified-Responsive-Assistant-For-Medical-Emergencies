import api, { getStoredToken } from './api';
import { MOCK_PREDICTION_HISTORY, MOCK_SYMPTOMS } from '../data/mockData';

/**
 * Prediction Service — Centralized API Interface
 * Integrates with AURA FastAPI ML Disease Prediction Service (Port 8001)
 * via the secure Java Spring Boot backend proxy (Port 8082).
 */

export const predictionService = {
  /**
   * Check connection to the Disease Prediction backend via Spring Boot proxy
   */
  async checkApiHealth() {
    try {
      const response = await api.get('/predict/health');
      return response;
    } catch (err) {
      console.warn('Prediction API health check failed:', err);
      throw err;
    }
  },

  /**
   * Unified Disease Risk Prediction API
   * Endpoint: POST /api/predict (React -> Spring Boot -> FastAPI)
   *
   * @param {string} disease - Model identifier (e.g. 'diabetes_pima', 'heart')
   * @param {Object} inputs - Key-value map of clinical parameters
   * @returns {Promise<Object>} Backend model response { disease, model, prediction, class_index, risk_percentage, class_probabilities, disclaimer }
   */
  async predict(disease, inputs) {
    return await api.post('/predict', { disease, inputs });
  },

  /**
   * Unified Multi-Model Health Risk Analysis
   * 1. Makes a POST request to http://localhost:8082/api/predict/analyze-all
   * 2. Attaches JWT token to headers: Authorization: Bearer <token>
   * 3. Reads token from localStorage.getItem('token') (with fallback cleanups)
   * 4. Enforces Content-Type: application/json
   *
   * @param {Object} payload - Mixed clinical parameters & symptoms
   * @returns {Promise<Object>} Ranked results { status, analyzed_models, results: [...] }
   */
  async analyzeAll(payload) {
    // 1. Resolve token from storage with robust sanitization
    let token = getStoredToken();
    if (!token) {
      // Direct fallback lookup across common storage keys
      token = localStorage.getItem('token') 
           || localStorage.getItem('aura_token') 
           || sessionStorage.getItem('aura_auth_token');
      if (token) {
        token = token.trim();
        if (token.startsWith('"') && token.endsWith('"')) {
          token = token.slice(1, -1).trim();
        }
        if (token.toLowerCase().startsWith('bearer ')) {
          token = token.slice(7).trim();
        }
      }
    }

    if (!token) {
      const err = new Error('Authentication Required: No valid JWT token found. Please sign in to run the triage assessment.');
      err.status = 401;
      throw err;
    }

    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    };

    const targetUrl = 'http://localhost:8082/api/predict/analyze-all';

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      let data = null;
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      if (!response.ok) {
        const err = new Error((data && data.message) || response.statusText || 'Analysis request failed');
        err.status = response.status;
        err.data = data;
        throw err;
      }

      return data;
    } catch (err) {
      // Windows IPv6 fallback: if 'localhost' throws 'Failed to fetch', retry via 127.0.0.1
      if (err.message && err.message.includes('Failed to fetch')) {
        try {
          const fallbackRes = await fetch('http://127.0.0.1:8082/api/predict/analyze-all', {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
          });

          if (fallbackRes.ok) {
            return await fallbackRes.json();
          }
        } catch {
          // If fallback fails, rethrow the original error
        }
      }
      throw err;
    }
  },

  /**
   * Backwards-compatible Diabetes Risk Prediction
   */
  async predictDiabetesPima(payload) {
    return await this.predict('diabetes_pima', payload);
  },

  /**
   * Backwards-compatible Heart Disease Risk Prediction
   */
  async predictHeart(payload) {
    return await this.predict('heart', payload);
  },

  /**
   * Fetch canonical symptom catalog for the Symptom-to-Disease ML classifier
   */
  async getSymptomCatalog() {
    return await api.get('/predict/symptoms/catalog');
  },

  /**
   * Predict diseases from selected clinical symptoms (React -> Spring Boot -> FastAPI)
   *
   * @param {string[]} symptoms - Selected symptom keys or labels
   * @param {number} topK - Number of ranked conditions to return
   * @returns {Promise<Object>}
   */
  async predictSymptoms(symptoms, topK = 5) {
    return await api.post('/predict/symptoms', { symptoms, top_k: topK });
  },

  /**
   * Fetch clinical symptom master list for triage reference
   */
  async getSymptoms() {
    try {
      return await api.get('/symptoms');
    } catch {
      return MOCK_SYMPTOMS;
    }
  },

  /**
   * Fetch prediction history for current patient
   */
  async getPredictionHistory() {
    try {
      return await api.get('/predictions/history');
    } catch {
      return MOCK_PREDICTION_HISTORY;
    }
  },
};

export default predictionService;
