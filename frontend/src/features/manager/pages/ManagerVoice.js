import StaffVoicePage from '../../../shared/components/StaffVoicePage';
import { staffUploadAudio, getStaffAnalyses } from '../api/managerApi';

export default function ManagerVoice() {
  return <StaffVoicePage uploadFn={staffUploadAudio} listFn={getStaffAnalyses} />;
}
