import StaffVoicePage from '../../../shared/components/StaffVoicePage';
import { staffUploadAudio, getStaffAnalyses } from '../api/adminApi';

export default function AdminVoice() {
  return <StaffVoicePage uploadFn={staffUploadAudio} listFn={getStaffAnalyses} />;
}
