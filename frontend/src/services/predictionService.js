import api from './api';
import { MOCK_PREDICTION_HISTORY, MOCK_SYMPTOMS } from '../data/mockData';

/**
 * Prediction Service — Centralized API Interface
 * Integrates with AURA FastAPI ML Disease Prediction Service (Port 8001)
 * and Java Spring Boot backend (Port 8082).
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
   * Check available models for a specific clinical module
   * @param {'thyroid' | 'cardio' | 'blood'} moduleName
   */
  async getModuleHealth(moduleName) {
    try {
      const response = await api.get('/predict/health');
      return response;
    } catch (err) {
      console.warn(`Module health check failed for ${moduleName}:`, err);
      throw err;
    }
  },

  /**
   * Real ML Model Inference: Diabetes Risk Prediction (Pima Indian Cohort)
   * Endpoint: POST /api/predict/diabetes (Spring Boot -> FastAPI)
   *
   * @param {Object} payload - { Pregnancies, Glucose, BloodPressure, SkinThickness, Insulin, BMI, DiabetesPedigreeFunction, Age }
   * @returns {Promise<Object>} Backend model response { model, prediction, class_index, risk_percentage, class_probabilities, disclaimer }
   */
  async predictDiabetesPima(payload) {
    const formattedPayload = {
      Pregnancies: parseFloat(payload.Pregnancies) || 0.0,
      Glucose: parseFloat(payload.Glucose) || 0.0,
      BloodPressure: parseFloat(payload.BloodPressure) || 0.0,
      SkinThickness: parseFloat(payload.SkinThickness) || 0.0,
      Insulin: parseFloat(payload.Insulin) || 0.0,
      BMI: parseFloat(payload.BMI) || 0.0,
      DiabetesPedigreeFunction: parseFloat(payload.DiabetesPedigreeFunction) || 0.0,
      Age: parseFloat(payload.Age) || 0.0,
    };

    const data = await api.post('/predict/diabetes', formattedPayload);

    // Persist into session storage for history/view
    const reportRecord = {
      id: `PRED-DIAB-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString().split('T')[0],
      time: new Date().toTimeString().slice(0, 5),
      condition: 'Type 2 Diabetes Risk Assessment',
      model: data.model,
      prediction: data.prediction,
      riskPercentage: data.risk_percentage,
      classProbabilities: data.class_probabilities,
      disclaimer: data.disclaimer,
      inputs: formattedPayload,
    };

    try {
      const stored = JSON.parse(sessionStorage.getItem('aura_mock_predictions') || '[]');
      sessionStorage.setItem('aura_mock_predictions', JSON.stringify([reportRecord, ...stored]));
    } catch {
      // Ignore storage errors
    }

    return { ...data, reportId: reportRecord.id };
  },

  /**
   * Real ML Model Inference: Cardiovascular Heart Disease Risk Prediction (Cleveland Cohort)
   * Endpoint: POST /api/predict/heart (Spring Boot -> FastAPI)
   *
   * @param {Object} payload - { age, sex, trestbps, chol, fbs, restecg, thalach }
   * @returns {Promise<Object>} Backend model response { model, prediction, class_index, risk_percentage, class_probabilities, disclaimer }
   */
  async predictHeart(payload) {
    const formattedPayload = {
      age: parseFloat(payload.age) || 0.0,
      sex: parseFloat(payload.sex) !== undefined ? parseFloat(payload.sex) : 1.0,
      trestbps: parseFloat(payload.trestbps) || 0.0,
      chol: parseFloat(payload.chol) || 0.0,
      fbs: parseFloat(payload.fbs) || 0.0,
      restecg: parseFloat(payload.restecg) || 0.0,
      thalach: parseFloat(payload.thalach) || 0.0,
    };

    const data = await api.post('/predict/heart', formattedPayload);

    const reportRecord = {
      id: `PRED-CARD-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString().split('T')[0],
      time: new Date().toTimeString().slice(0, 5),
      condition: 'Cardiovascular Heart Disease Risk Assessment',
      model: data.model,
      prediction: data.prediction,
      riskPercentage: data.risk_percentage,
      classProbabilities: data.class_probabilities,
      disclaimer: data.disclaimer,
      inputs: formattedPayload,
    };

    try {
      const stored = JSON.parse(sessionStorage.getItem('aura_mock_predictions') || '[]');
      sessionStorage.setItem('aura_mock_predictions', JSON.stringify([reportRecord, ...stored]));
    } catch {
      // Ignore storage errors
    }

    return { ...data, reportId: reportRecord.id };
  },

  /**
   * Fetch clinical symptom master list
   */
  async getSymptoms() {
    try {
      return await api.get('/symptoms');
    } catch {
      // Fallback to frontend dataset
      return MOCK_SYMPTOMS;
    }
  },

  /**
   * Analyze symptoms pattern (for general triage exploration)
   */
  async analyzeSymptoms(payload) {
    try {
      return await api.post('/predictions/analyze', payload);
    } catch {
      const selectedNames = payload.symptoms || [];
      const newId = `PRED-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date();

      let condition = 'Acute Viral Upper Respiratory Infection';
      let riskLevel = 'Low Attention';
      let urgencyColor = 'blue';
      let confidence = 87;

      if (selectedNames.some(s => s.toLowerCase().includes('chest') || s.toLowerCase().includes('breath'))) {
        condition = 'Acute Respiratory Distress Pattern';
        riskLevel = 'High Attention';
        urgencyColor = 'red';
        confidence = 91;
      } else if (selectedNames.some(s => s.toLowerCase().includes('headache') || s.toLowerCase().includes('dizziness'))) {
        condition = 'Neurological Tension / Migraine Syndrome';
        riskLevel = 'Moderate Attention';
        urgencyColor = 'amber';
        confidence = 81;
      } else if (selectedNames.some(s => s.toLowerCase().includes('nausea') || s.toLowerCase().includes('cramps') || s.toLowerCase().includes('diarrhea'))) {
        condition = 'Gastrointestinal Inflammation';
        riskLevel = 'Moderate Attention';
        urgencyColor = 'amber';
        confidence = 84;
      }

      const result = {
        id: newId,
        date: now.toISOString().split('T')[0],
        time: now.toTimeString().slice(0, 5),
        predictedCondition: condition,
        confidence,
        riskLevel,
        urgencyColor,
        symptomsCount: selectedNames.length,
        symptoms: selectedNames,
        demographics: {
          ageRange: payload.ageRange || 'Not specified',
          sex: payload.sex || 'Not specified',
          duration: payload.duration || 'Not specified',
          severity: payload.severity || 'Moderate',
        },
        description: `Clinical pattern analysis indicates alignment with ${condition}. Recommended self-monitoring and clinical follow-up as necessary.`,
        precautions: [
          'Stay adequately hydrated and ensure rest.',
          'Monitor body temperature and symptom progression twice daily.',
          'Keep a record of any new or worsening symptoms.'
        ],
        recommendedActions: riskLevel === 'High Attention' 
          ? ['Seek immediate urgent medical evaluation.', 'Do not drive if feeling dizzy or faint.', 'Have emergency contacts notified.']
          : ['Monitor symptoms for 48 hours.', 'Schedule primary care consultation if symptoms persist.', 'Maintain rest and adequate fluid intake.']
      };

      try {
        const stored = JSON.parse(sessionStorage.getItem('aura_mock_predictions') || '[]');
        sessionStorage.setItem('aura_mock_predictions', JSON.stringify([result, ...stored]));
      } catch {
        // Ignore
      }

      return result;
    }
  },

  /**
   * Fetch prediction report by ID
   */
  async getPredictionById(id) {
    try {
      return await api.get(`/predictions/${id}`);
    } catch {
      try {
        const stored = JSON.parse(sessionStorage.getItem('aura_mock_predictions') || '[]');
        const found = stored.find(p => p.id === id);
        if (found) return found;
      } catch {
        // Fallback
      }
      return MOCK_PREDICTION_HISTORY.find(p => p.id === id) || MOCK_PREDICTION_HISTORY[0];
    }
  },

  /**
   * Fetch prediction history for current patient
   */
  async getPredictionHistory() {
    try {
      return await api.get('/predictions/history');
    } catch {
      try {
        const stored = JSON.parse(sessionStorage.getItem('aura_mock_predictions') || '[]');
        const existingIds = new Set(stored.map(s => s.id));
        const combined = [...stored, ...MOCK_PREDICTION_HISTORY.filter(m => !existingIds.has(m.id))];
        return combined;
      } catch {
        return MOCK_PREDICTION_HISTORY;
      }
    }
  }
};

export default predictionService;
