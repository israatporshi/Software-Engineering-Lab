import api from './api'

export const categoryNames = {
  roads: 'ROAD_DAMAGE',
  water: 'WATER_SUPPLY',
  drainage: 'DRAINAGE',
  electricity: 'ELECTRICITY',
  sanitation: 'WASTE_MANAGEMENT',
  other: 'OTHER',
}

export function categoryKey(name) {
  return Object.keys(categoryNames).find((key) => categoryNames[key] === name) || 'other'
}

export async function analyzeComplaint(description) {
  const { data } = await api.post('/complaints/analyze', { description }, { timeout: 120000 })
  return data.analysis
}

function toCard(complaint) {
  return {
    ...complaint,
    complaint_id: complaint.complaintId,
    reference_code: complaint.trackingNumber,
    category: categoryKey(complaint.category?.categoryName),
    location_text: complaint.locationAddress,
    department_name: complaint.department?.departmentName,
    created_at: complaint.createdAt,
    transcript: complaint.originalTranscript,
    status: complaint.status === 'NEEDS_REVIEW' ? 'under_review' : complaint.status.toLowerCase(),
  }
}

export const listComplaints = () => api.get('/complaints')

export async function myComplaints() {
  const response = await api.get('/complaints/my-complaints')
  return response.data.data.complaints.map(toCard)
}

export async function getComplaint(complaintId) {
  const response = await api.get(`/complaints/${complaintId}`)
  const complaint = response.data.data.complaint
  if (complaint) response.data.data = toCard(complaint)
  return response
}

export function createComplaint(complaint, cookieSession) {
  if (!cookieSession) return api.post('/complaints', complaint)
  return api.post('/complaints', {
    title: Array.from(complaint.description).slice(0, 100).join(''),
    description: complaint.description,
    categoryName: categoryNames[complaint.category],
    locationAddress: complaint.location_text,
    latitude: complaint.latitude,
    longitude: complaint.longitude,
    originalTranscript: complaint.transcript,
  })
}
export const updateComplaintStatus = (complaintId, status) =>
  api.patch(`/complaints/${complaintId}/status`, status)
export const assignComplaint = (complaintId, departmentId) =>
  api.patch(`/complaints/${complaintId}/assign`, {
    department_id: departmentId,
  })
export const uploadComplaintEvidence = (complaintId, evidence) =>
  api.post(`/complaints/${complaintId}/evidence`, evidence, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
