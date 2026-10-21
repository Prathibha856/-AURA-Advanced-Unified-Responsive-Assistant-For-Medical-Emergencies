import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import predictionService from '../services/predictionService';
import {
  Activity,
  Heart,
  Droplet,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Loader2,
  ShieldAlert,
  Stethoscope,
  ChevronRight,
  FlaskConical,
  User,
  Thermometer,
  FileText,
  ArrowRight,
} from 'lucide-react';

const INITIAL_FORM = {
  // Demographics
  age: 52,
  gender: '1', // 1: Male, 0: Female
  bmi: 28.4,

  // Labs
  glucose: 145,
  hemoglobin: 13.2,
  tt4: 110,
  triglycerides: 180,
  heartRate: 78,
  bloodPressure: 135,

  // Symptoms
  fatigue: false,
  paleSkin: false,
  frequentUrination: true,
  swelling: false,
};

const SAMPLE_HEALTHY = {
  age: 32,
  gender: '0',
  bmi: 22.1,
  glucose: 88,
  hemoglobin: 14.1,
  tt4: 105,
  triglycerides: 120,
  heartRate: 68,
  bloodPressure: 118,
  fatigue: false,
  paleSkin: false,
  frequentUrination: false,
  swelling: false,
};

const SAMPLE_ELEVATED = {
  age: 58,
  gender: '1',
  bmi: 33.2,
  glucose: 195,
  hemoglobin: 11.5,
  tt4: 65,
  triglycerides: 245,
  heartRate: 92,
  bloodPressure: 155,
  fatigue: true,
  paleSkin: true,
  frequentUrination: true,
  swelling: true,
};

function formatDiseaseName(id) {
  const titles = {
    ckd: 'Chronic Kidney Disease',
    diabetes_pima: 'Type 2 Diabetes',
    diabetes_brfss: 'Diabetes Assessment (Population Cohort)',
    heart: 'Cardiovascular Heart Disease',
    thyroid: 'Thyroid Dysfunction',
    liver: 'Liver Disease',
    vitamin_deficiency: 'Nutritional & Vitamin Deficiency',
    anemia_kaggle: 'Anemia Risk (Demographic Model)',
    anemia_mendeley: 'Anemia Risk (Clinical Cohort)',
  };
  return titles[id] || id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function getRiskCategory(percentage) {
  if (percentage >= 70) {
    return {
      label: 'High Risk',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      barClass: 'bg-rose-500',
      textClass: 'text-rose-600',
      borderClass: 'border-rose-200',
      icon: AlertTriangle,
    };
  }
  if (percentage >= 40) {
    return {
      label: 'Moderate Risk',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-600',
      borderClass: 'border-amber-200',
      icon: AlertCircle,
    };
  }
  return {
    label: 'Low Risk',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-600',
    borderClass: 'border-emerald-200',
    icon: CheckCircle2,
  };
}

export default function Predict() {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [analysisResult, setAnalysisResult] = useState(null);

  const handleNumberChange = (field, val) => {
    setFormData((prev) => ({ ...prev, [field]: val === '' ? '' : Number(val) }));
    setServerError('');
  };

  const handleCheckboxChange = (field) => {
    setFormData((prev) => ({ ...prev, [field]: !prev[field] }));
    setServerError('');
  };

  const handleReset = () => {
    setFormData(INITIAL_FORM);
    setAnalysisResult(null);
    setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setServerError('');

    // Prepare unified payload matching clinical feature aliases across all backend models
    const payload = {
      Age: Number(formData.age),
      age: Number(formData.age),
      sex: Number(formData.gender),
      Gender: Number(formData.gender),
      BMI: Number(formData.bmi),
      bmi: Number(formData.bmi),

      // Labs
      Glucose: Number(formData.glucose),
      glucose: Number(formData.glucose),
      fbs: Number(formData.glucose) > 120 ? 1 : 0,
      Hemoglobin: Number(formData.hemoglobin),
      hemoglobin: Number(formData.hemoglobin),
      hemo: Number(formData.hemoglobin),
      TT4: Number(formData.tt4),
      tt4: Number(formData.tt4),
      chol: Number(formData.triglycerides),
      cholesterol: Number(formData.triglycerides),
      LBXTLG: Number(formData.triglycerides),
      thalach: Number(formData.heartRate),
      heartRate: Number(formData.heartRate),
      trestbps: Number(formData.bloodPressure),
      BloodPressure: Number(formData.bloodPressure),
      bp: Number(formData.bloodPressure),

      // Symptoms & Clinical surrogates
      has_fatigue: formData.fatigue ? 1 : 0,
      has_pale_skin: formData.paleSkin ? 1 : 0,
      frequent_urination: formData.frequentUrination ? 1 : 0,
      su: formData.frequentUrination ? 1 : 0,
      swelling: formData.swelling ? 1 : 0,
      ane: formData.paleSkin || formData.swelling ? 1 : 0,
    };

    try {
      const response = await predictionService.analyzeAll(payload);
      setAnalysisResult(response);
    } catch (err) {
      console.error('Analyze-all triage analysis failed:', err);
      if (err.status === 401 || err.status === 403) {
        setServerError('Authentication Required: Please sign in through the AURA Access Portal to run clinical risk assessments.');
      } else if (err.status === 503) {
        setServerError('AI Prediction Service Offline: The microservice is currently unreachable on port 8001.');
      } else {
        setServerError(err.message || 'An unexpected error occurred during multi-model clinical inference.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/60 text-slate-800 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header Banner */}
        <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200/80 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-64 h-64 bg-indigo-50/50 rounded-full blur-3xl pointer-events-none" />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                <Stethoscope className="w-3.5 h-3.5 text-indigo-600" />
                <span>AURA Clinical Decision Support</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
                Comprehensive Health Risk Assessment
              </h1>
              <p className="text-sm md:text-base text-slate-500 max-w-2xl leading-relaxed">
                Enter demographic metrics, routine laboratory biomarkers, and observed symptoms. AURA’s multi-model machine learning pipeline concurrently estimates clinical risk profiles across cardiovascular, metabolic, renal, and nutritional indicators.
              </p>
            </div>

            {/* Quick Demo Pre-fills */}
            <div className="flex flex-wrap md:flex-col gap-2 items-start md:items-end text-xs">
              <span className="text-slate-400 font-medium">Quick Presets:</span>
              <div className="inline-flex gap-2">
                <button
                  type="button"
                  onClick={() => setFormData(SAMPLE_HEALTHY)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium transition-all"
                >
                  Healthy Baseline
                </button>
                <button
                  type="button"
                  onClick={() => setFormData(SAMPLE_ELEVATED)}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 text-rose-700 font-medium transition-all"
                >
                  Elevated Biomarkers
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Server / Auth Error Notice */}
        {serverError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">{serverError}</p>
              {serverError.includes('Authentication') && (
                <Link
                  to="/access"
                  className="inline-flex items-center gap-1 mt-2 font-bold text-rose-800 underline hover:text-rose-900"
                >
                  Go to Login Portal <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Main Intake Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 md:p-8 space-y-8">
          
          {/* Section 1: Demographics */}
          <div>
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
              <User className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                1. Patient Demographics
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Age (Years)
                </label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  required
                  value={formData.age}
                  onChange={(e) => handleNumberChange('age', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Biological Sex
                </label>
                <select
                  value={formData.gender}
                  onChange={(e) => setFormData((prev) => ({ ...prev, gender: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                >
                  <option value="1">Male</option>
                  <option value="0">Female</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Body Mass Index (BMI)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="10"
                  max="70"
                  required
                  value={formData.bmi}
                  onChange={(e) => handleNumberChange('bmi', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Laboratory Biomarkers & Vitals */}
          <div>
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
              <FlaskConical className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                2. Laboratory Biomarkers & Vitals
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Glucose <span className="text-slate-400 font-normal">(mg/dL)</span>
                </label>
                <input
                  type="number"
                  min="40"
                  max="450"
                  value={formData.glucose}
                  onChange={(e) => handleNumberChange('glucose', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hemoglobin <span className="text-slate-400 font-normal">(g/dL)</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="3"
                  max="25"
                  value={formData.hemoglobin}
                  onChange={(e) => handleNumberChange('hemoglobin', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Total Thyroxine / TT4 <span className="text-slate-400 font-normal">(nmol/L)</span>
                </label>
                <input
                  type="number"
                  min="10"
                  max="350"
                  value={formData.tt4}
                  onChange={(e) => handleNumberChange('tt4', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Triglycerides / Cholesterol <span className="text-slate-400 font-normal">(mg/dL)</span>
                </label>
                <input
                  type="number"
                  min="50"
                  max="600"
                  value={formData.triglycerides}
                  onChange={(e) => handleNumberChange('triglycerides', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Heart Rate <span className="text-slate-400 font-normal">(bpm)</span>
                </label>
                <input
                  type="number"
                  min="40"
                  max="220"
                  value={formData.heartRate}
                  onChange={(e) => handleNumberChange('heartRate', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Systolic Blood Pressure <span className="text-slate-400 font-normal">(mm Hg)</span>
                </label>
                <input
                  type="number"
                  min="70"
                  max="240"
                  value={formData.bloodPressure}
                  onChange={(e) => handleNumberChange('bloodPressure', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Symptoms */}
          <div>
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
              <Thermometer className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                3. Observed Clinical Symptoms
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              <label
                className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  formData.fatigue
                    ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 shadow-sm'
                    : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={formData.fatigue}
                  onChange={() => handleCheckboxChange('fatigue')}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                />
                <span className="text-sm font-semibold select-none">Chronic Fatigue</span>
              </label>

              <label
                className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  formData.paleSkin
                    ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 shadow-sm'
                    : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={formData.paleSkin}
                  onChange={() => handleCheckboxChange('paleSkin')}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                />
                <span className="text-sm font-semibold select-none">Pale Skin / Pallor</span>
              </label>

              <label
                className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  formData.frequentUrination
                    ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 shadow-sm'
                    : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={formData.frequentUrination}
                  onChange={() => handleCheckboxChange('frequentUrination')}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                />
                <span className="text-sm font-semibold select-none">Frequent Urination</span>
              </label>

              <label
                className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  formData.swelling
                    ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 shadow-sm'
                    : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={formData.swelling}
                  onChange={() => handleCheckboxChange('swelling')}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                />
                <span className="text-sm font-semibold select-none">Peripheral Swelling</span>
              </label>

            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handleReset}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 text-sm font-medium transition-all"
            >
              <RotateCcw className="w-4 h-4 text-slate-500" />
              <span>Reset Values</span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md shadow-indigo-200 hover:shadow-lg hover:shadow-indigo-300 disabled:opacity-50 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Processing Multi-Model Inference...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-indigo-200" />
                  <span>Run AI Triage Analysis</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Results Dashboard */}
        {analysisResult && (
          <div className="space-y-6 pt-4 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">
                  Triage Risk Stratification
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ranked by predicted statistical likelihood across {analysisResult.analyzed_models} analyzed clinical models.
                </p>
              </div>

              <div className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 self-start sm:self-auto">
                {analysisResult.analyzed_models} Models Evaluated
              </div>
            </div>

            {analysisResult.results && analysisResult.results.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {analysisResult.results.map((item, idx) => {
                  const riskScore = Math.round(item.risk_percentage);
                  const category = getRiskCategory(riskScore);
                  const CategoryIcon = category.icon;

                  return (
                    <div
                      key={item.disease || idx}
                      className="bg-white rounded-2xl p-5 md:p-6 border border-slate-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4"
                    >
                      {/* Top Header Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${category.badgeClass}`}
                            >
                              <CategoryIcon className="w-3 h-3" />
                              <span>{category.label}</span>
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium">
                              #{idx + 1} Priority
                            </span>
                          </div>
                          <h3 className="text-base md:text-lg font-bold text-slate-900">
                            {formatDiseaseName(item.disease)}
                          </h3>
                        </div>

                        {/* Right side: Risk Percentage */}
                        <div className="text-right">
                          <span className={`text-2xl md:text-3xl font-black tracking-tight ${category.textClass}`}>
                            {riskScore}%
                          </span>
                          <span className="block text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                            Risk Index
                          </span>
                        </div>
                      </div>

                      {/* Colored Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ease-out ${category.barClass}`}
                            style={{ width: `${Math.max(riskScore, 4)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                          <span>0% Baseline</span>
                          <span>Predicted Risk: {item.prediction || (riskScore >= 50 ? 'Positive' : 'Negative')}</span>
                          <span>100% Critical</span>
                        </div>
                      </div>

                      {/* Disclaimer */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="italic">AI Risk Estimate. Consult a physician.</span>
                        <span className="text-indigo-600 font-semibold cursor-pointer hover:underline">
                          Triage Details →
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-slate-400 mx-auto" />
                <h3 className="text-base font-bold text-slate-700">No Conditions Exceeded Clinical Risk Thresholds</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  The provided laboratory values and vital signs do not correlate with high-probability risk patterns across currently active diagnostic models.
                </p>
              </div>
            )}

            {/* Bottom Global Clinical Disclaimer */}
            <div className="rounded-2xl p-4 bg-slate-100/80 border border-slate-200 text-xs text-slate-500 leading-relaxed flex items-start gap-3">
              <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>
                <strong>Clinical Decision Support Disclaimer:</strong> The risk percentages generated above represent statistical estimations derived from validated diagnostic training cohorts. They are intended solely for triage stratification and health screening decision support. They do not constitute a definitive medical diagnosis. If acute symptoms or emergencies occur, seek immediate licensed clinical attention.
              </span>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
