import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Trash2, Shield, User as UserIcon, Edit, Calendar, MapPin, X, TrendingUp, Eye, Copy, MessageCircle, Ticket, Star, Layers } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';
import AdminHeroEditor from '../components/admin/AdminHeroEditor';
import AdminScheduleEditor from '../components/admin/AdminScheduleEditor';
import AdminLeaderEditor from '../components/admin/AdminLeaderEditor';
import AdminEditorialEditor from '../components/admin/AdminEditorialEditor';
import AdminPartnerEditor from '../components/admin/AdminPartnerEditor';
import AdminEventEditor from '../components/admin/AdminEventEditor';
import AdminUserEditor from '../components/admin/AdminUserEditor';
import AdminTicketEditor from '../components/admin/AdminTicketEditor';
import PhotopeaStudio from '../components/admin/PhotopeaStudio';
import WhatsAppAuthModal from '../components/admin/WhatsAppAuthModal';
import { compressImageIfNeeded } from '../utils/imageCompressor';
import { toast } from 'react-hot-toast';

const Admin = () => {
  const navigate = useNavigate();
  const [token, setToken] = useState(localStorage.getItem('adminToken'));
  const [activeTab, setActiveTab] = useState('event');

  const [data, setData] = useState({ event: [], hero: [], partners: [], leaders: [], editorials: [], schedule: [], config: {}, users: [], tickets: [], leaderboard: [] });
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({});
  const [isUploading, setIsUploading] = useState(false);
  const [showConfigOptions, setShowConfigOptions] = useState(false);
  const [selectedSeller, setSelectedSeller] = useState(null);
  const [adminUser, setAdminUser] = useState(null);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);

  useEffect(() => {
    if (!token || token === 'undefined') {
      navigate('/login');
      return;
    }
    fetchData();
    if (!adminUser) fetchAdminUser();
  }, [token, activeTab]);

  const fetchAdminUser = async () => {
    try {
      const res = await api.get('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
      if (res.data?.user?.role !== 'admin') {
        toast.error('Admin access required');
        handleLogout();
        return;
      }
      setAdminUser(res.data.user);
    } catch (e) {
      if (e.response?.status === 401) handleLogout();
      console.error('Fetch admin user error:', e);
    }
  };

  const fetchData = async () => {
    try {
      const endpoints = {
        event: '/admin/event',
        hero: '/admin/hero',
        partners: '/admin/partners',
        leaders: '/admin/leaders',
        editorials: '/admin/editorials',
        schedule: '/admin/schedule',
        config: '/admin/config',
        users: '/admin/users',
        orders: '/admin/orders',
        transactions: '/admin/orders',
        leaderboard: '/admin/leaderboard'
      };
      const apiEndpoint = activeTab === 'settings' ? 'config' : activeTab;
      const [res, eventsRes] = await Promise.all([
        api.get(endpoints[apiEndpoint], {
          headers: { Authorization: `Bearer ${token}` }
        }),
        (apiEndpoint === 'orders' || apiEndpoint === 'transactions') && (!data.event || data.event.length === 0)
          ? api.get('/admin/event', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
          : Promise.resolve(null)
      ]);
      const fetchedData = res.data.data;
      setData(prev => ({
        ...prev,
        [apiEndpoint]: fetchedData,
        ...(eventsRes?.data?.data ? { event: eventsRes.data.data } : {})
      }));
      
      if (activeTab === 'settings') {
        setFormData(fetchedData || {});
      }
      
      if (activeTab === 'hero' || activeTab === 'schedule') {
        const item = fetchedData && fetchedData.length > 0 ? fetchedData[0] : { isNew: true, isActive: true, showBadge: true, overlayOpacity: 50, headingSize: 'Large (Default)', sectionHeight: '85vh', sessions: [] };
        setEditingItem(item);
        setFormData(item);
      }
    } catch (error) {
      if (error.response?.status === 401) handleLogout();
      console.error('Fetch error:', error);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('userToken');
    localStorage.removeItem('scannerToken');
    localStorage.removeItem('scannerUser');
    setToken(null);
    navigate('/login');
  };

  const handleToggleRole = async (user) => {
    if (token === 'virtual_preview_token') {
      toast.success('Role updated (Preview Mode)', { style: { background: '#333', color: '#fff' } });
      return;
    }
    try {
      let newRole = 'user';
      if (user.role === 'user') newRole = 'admin';
      else if (user.role === 'admin') newRole = 'scanner';
      else newRole = 'user';
      await api.put(`/admin/users/${user._id}`, { ...user, role: newRole }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
      toast.success(`Role updated to ${newRole}`, { style: { background: '#333', color: '#fff' } });
    } catch (error) {
      toast.error('Failed to update role', { style: { background: '#333', color: '#fff' } });
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure?')) return;
    if (token === 'virtual_preview_token') {
      setData(prev => ({
        ...prev,
        [activeTab]: prev[activeTab].filter(item => item._id !== id)
      }));
      return;
    }
    try {
      await api.delete(`/admin/${activeTab}/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
    } catch (error) {
      toast.error('Delete failed', { style: { background: '#333', color: '#fff' } });
    }
  };

  const handleSetVenueBanner = async (eventId) => {
    try {
      await api.put(`/admin/event/${eventId}/set-banner`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setData(prev => ({
        ...prev,
        event: (prev.event || []).map(ev => ({
          ...ev,
          isVenueBanner: ev._id === eventId
        }))
      }));
      window.dispatchEvent(new CustomEvent('venue-banner-updated'));
      toast.success('⭐ Navbar Venue Banner updated successfully!', { style: { background: '#333', color: '#fff' } });
    } catch (err) {
      console.error('Failed to set venue banner:', err);
      toast.error('Failed to update venue banner');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (token === 'virtual_preview_token') {
      setData(prev => {
        const currentData = prev[activeTab];
        if (editingItem?._id) {
          return { ...prev, [activeTab]: currentData.map(item => item._id === editingItem._id ? { ...item, ...formData } : item) };
        } else {
          const newItem = { ...formData, _id: Date.now().toString() };
          return { ...prev, [activeTab]: [...currentData, newItem] };
        }
      });
      if (activeTab !== 'hero') {
        setEditingItem(null);
        setFormData({});
      }
      toast.success('Successfully saved (Preview Mode)!', {
        style: { background: '#333', color: '#fff' }
      });
      return;
    }
    try {
      const apiEndpoint = activeTab === 'settings' ? 'config' : activeTab;
      if (apiEndpoint === 'config') {
        await api.put(`/admin/config`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else if (editingItem?._id) {
        await api.put(`/admin/${apiEndpoint}/${editingItem._id}`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        await api.post(`/admin/${apiEndpoint}`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      if (activeTab !== 'hero' && activeTab !== 'settings') {
        setEditingItem(null);
        setFormData({});
      }
      fetchData();
      toast.success('Successfully saved & published!', {
        style: { background: '#333', color: '#fff' }
      });
    } catch (error) {
      toast.error('Save failed: ' + (error.response?.data?.message || error.message), {
        style: { background: '#333', color: '#fff' }
      });
    }
  };

  const openForm = (item = null) => {
    setEditingItem(item || { isNew: true });
    setFormData(item || { isActive: true, displayOrder: 0 });
  };

  const handleImageUpload = async (e, field) => {
    let file = e.target?.files?.[0];
    if (!file) return;

    if (token === 'virtual_preview_token') {
      toast.error('Uploads are disabled in virtual preview mode.', { style: { background: '#333', color: '#fff' } });
      return;
    }

    setIsUploading(true);

    try {
      if (file.type?.startsWith('image/')) {
        file = await compressImageIfNeeded(file);
      }

      const form = new FormData();
      form.append('image', file);

      const res = await api.post('/admin/upload', form, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      const uploadedUrl = res.data?.url;
      if (uploadedUrl) {
        setFormData(prev => {
          const updated = { ...prev };
          if (Array.isArray(field)) {
            field.forEach(f => { updated[f] = uploadedUrl; });
          } else {
            updated[field] = uploadedUrl;
          }
          return updated;
        });
        toast.success('Image uploaded successfully!', { style: { background: '#333', color: '#fff' } });
      }
    } catch (error) {
      console.error('Upload error:', error);
      toast.error('Upload failed: ' + (error.response?.data?.message || error.message), { style: { background: '#333', color: '#fff' } });
    } finally {
      setIsUploading(false);
      if (e.target && 'value' in e.target) {
        e.target.value = '';
      }
    }
  };

  if (!token) {
    return null;
  }

  const renderForm = () => (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <form onSubmit={handleSave} className="bg-zinc-900 p-8 rounded-xl border border-zinc-700 w-full max-w-lg">
        <h3 className="text-xl font-bold mb-6 text-white uppercase">{editingItem?.isNew ? 'Create' : 'Edit'} {activeTab.slice(0,-1)}</h3>
        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
          {activeTab === 'users' && (
            <>
              <input type="text" placeholder="Name" value={formData.name || ''} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" required />
              <input type="email" placeholder="Email" value={formData.email || ''} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" required />
              <input type={editingItem?.isNew ? "password" : "text"} placeholder={editingItem?.isNew ? "Password (Required)" : "Password (leave blank to keep current)"} value={formData.password || ''} onChange={e => setFormData({...formData, password: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" required={editingItem?.isNew} />
              <input type="text" placeholder="Phone" value={formData.phone || ''} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" />
              <select value={formData.role || 'user'} onChange={e => setFormData({...formData, role: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white">
                <option value="user">User</option>
                <option value="admin">Admin</option>
                <option value="scanner">Scanner</option>
              </select>
              <select value={formData.status || 'Active'} onChange={e => setFormData({...formData, status: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </>
          )}

          {activeTab === 'hero' && (
            <>
              <input type="text" placeholder="Title" value={formData.title || ''} onChange={e => setFormData({...formData, title: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" required />
              <input type="text" placeholder="Badge Text (e.g. UNLOCKED)" value={formData.badgeText || ''} onChange={e => setFormData({...formData, badgeText: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" />
              <div className="flex gap-2 items-center">
                <input type="text" placeholder="Media URL (Image or Video link)" value={formData.mediaUrl || ''} onChange={e => setFormData({...formData, mediaUrl: e.target.value})} className="flex-1 p-2 bg-black border border-zinc-700 rounded text-white" required />
                <label className="bg-zinc-800 px-4 py-2 rounded text-white cursor-pointer hover:bg-zinc-700 text-sm font-bold whitespace-nowrap">
                  {isUploading ? 'Uploading...' : 'Upload'}
                  <input type="file" className="hidden" onChange={e => handleImageUpload(e, 'mediaUrl')} accept="image/*,video/*" disabled={isUploading} />
                </label>
              </div>
              <select value={formData.mediaType || 'image'} onChange={e => setFormData({...formData, mediaType: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white">
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
              <label className="flex items-center text-white"><input type="checkbox" checked={formData.isActive !== false} onChange={e => setFormData({...formData, isActive: e.target.checked})} className="mr-2" /> Active</label>
            </>
          )}
          {activeTab === 'schedule' && (
            <>
              <input type="text" placeholder="Title (e.g. FORMULA 1 AWS HUNGARIAN GRAND PRIX)" value={formData.title || ''} onChange={e => setFormData({...formData, title: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" required />
              <div className="flex gap-2 items-center">
                <input type="text" placeholder="Banner Image URL" value={formData.bannerImage || ''} onChange={e => setFormData({...formData, bannerImage: e.target.value})} className="flex-1 p-2 bg-black border border-zinc-700 rounded text-white" required />
                <label className="bg-zinc-800 px-4 py-2 rounded text-white cursor-pointer hover:bg-zinc-700 text-sm font-bold whitespace-nowrap">
                  {isUploading ? 'Uploading...' : 'Upload'}
                  <input type="file" className="hidden" onChange={e => handleImageUpload(e, 'bannerImage')} accept="image/*" disabled={isUploading} />
                </label>
              </div>
              <input type="text" placeholder="Location Name (e.g. KUTUS)" value={formData.locationName || ''} onChange={e => setFormData({...formData, locationName: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" />
              <input type="url" placeholder="Google Maps Embed Link for Map (Optional)" value={formData.locationLink || ''} onChange={e => setFormData({...formData, locationLink: e.target.value})} className="w-full p-2 bg-black border border-zinc-700 rounded text-white" />
              <label className="flex items-center text-white"><input type="checkbox" checked={formData.isActive !== false} onChange={e => setFormData({...formData, isActive: e.target.checked})} className="mr-2" /> Active</label>
              
              <div className="border border-zinc-700 p-4 rounded bg-black">
                <div className="flex justify-between items-center mb-4">
                  <span className="font-bold text-sm text-zinc-400">Sessions</span>
                  <button type="button" onClick={() => setFormData({...formData, sessions: [...(formData.sessions || []), { date: '', month: '', title: '' }]})} className="bg-f1-red px-2 py-1 rounded text-xs">+ Add Session</button>
                </div>
                {(formData.sessions || []).map((session, idx) => (
                  <div key={idx} className="flex gap-2 mb-2 items-center">
                    <input type="text" placeholder="Date (24)" value={session.date} onChange={e => { const newSessions = [...formData.sessions]; newSessions[idx].date = e.target.value; setFormData({...formData, sessions: newSessions}); }} className="w-16 p-2 bg-zinc-900 border border-zinc-700 rounded text-white text-sm" />
                    <input type="text" placeholder="Month (JUL)" value={session.month} onChange={e => { const newSessions = [...formData.sessions]; newSessions[idx].month = e.target.value; setFormData({...formData, sessions: newSessions}); }} className="w-20 p-2 bg-zinc-900 border border-zinc-700 rounded text-white text-sm" />
                    <input type="text" placeholder="Title (PRACTICE 1)" value={session.title} onChange={e => { const newSessions = [...formData.sessions]; newSessions[idx].title = e.target.value; setFormData({...formData, sessions: newSessions}); }} className="flex-1 p-2 bg-zinc-900 border border-zinc-700 rounded text-white text-sm" />

                    <button type="button" onClick={() => { const newSessions = formData.sessions.filter((_, i) => i !== idx); setFormData({...formData, sessions: newSessions}); }} className="text-red-500 hover:text-red-400 font-bold px-2">X</button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-4">
          <button type="button" onClick={() => setEditingItem(null)} className="px-4 py-2 text-zinc-400 hover:text-white" disabled={isUploading}>Cancel</button>
          <button type="submit" className={`px-6 py-2 font-bold rounded ${isUploading ? 'bg-zinc-600 text-zinc-400 cursor-not-allowed' : 'bg-f1-red text-white'}`} disabled={isUploading}>Save</button>
        </div>
      </form>
    </div>
  );

  return (
    <AdminLayout activeTab={activeTab} onTabChange={(tab) => {
      setActiveTab(tab);
      if (tab === 'hero' || tab === 'schedule') {
        const item = data[tab] && data[tab].length > 0 ? data[tab][0] : { isNew: true };
        setEditingItem(item);
        setFormData(item);
      } else {
        setEditingItem(null);
        setFormData({});
      }
      if (tab === 'settings') setFormData(data.config || {});
    }} onLogout={handleLogout} adminUser={adminUser}>
      
      {activeTab !== 'orders' && activeTab !== 'transactions' && activeTab !== 'whatsapp' && (
        <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 sm:gap-0">
          <div>
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-1">
              {activeTab === 'users' ? 'Users' : 
               activeTab === 'settings' ? 'Website Settings' : 
               activeTab === 'dashboard' ? 'Dashboard Overview' : 
               activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
            </h2>
            <p className="text-sm text-zinc-400">
              {activeTab === 'users' ? 'Manage all registered users' : 
               activeTab === 'dashboard' ? "Welcome back! Here's what's happening with your business." :
               'Manage your platform content.'}
            </p>
          </div>
          
          {activeTab !== 'settings' && activeTab !== 'dashboard' && activeTab !== 'hero' && activeTab !== 'schedule' && activeTab !== 'leaderboard' && (!editingItem || (activeTab !== 'leaders' && activeTab !== 'editorials' && activeTab !== 'partners' && activeTab !== 'event')) && (
            <button 
              onClick={() => openForm()} 
              className="w-full sm:w-auto justify-center bg-[#00b87c] text-white font-bold px-4 py-2.5 rounded-lg hover:bg-[#00a36d] transition-colors flex items-center gap-2 shadow-lg shadow-[#00b87c]/20"
            >
              + Add {activeTab === 'users' ? 'User' : 'New'}
            </button>
          )}
        </div>
      )}

        <div className={(activeTab === 'hero' || activeTab === 'schedule' || activeTab === 'leaders' || activeTab === 'editorials' || activeTab === 'partners' || activeTab === 'event' || activeTab === 'users' || activeTab === 'orders' || activeTab === 'transactions') ? "" : "bg-[#1e293b] rounded-xl border border-zinc-800 overflow-hidden shadow-sm"}>
          {activeTab === 'users' && !editingItem && (
            <div className="bg-[#0f172a] p-5 rounded-xl border border-zinc-800 mb-6 shadow-lg">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={20} />
                <input 
                  type="text" 
                  placeholder="Search by name, email, or phone..." 
                  className="w-full bg-[#1e293b] border border-zinc-700 text-white rounded-xl pl-12 pr-4 py-3.5 focus:outline-none focus:border-[#00b87c] transition-colors"
                />
              </div>
            </div>
          )}
          {activeTab === 'settings' ? (
            <form onSubmit={handleSave} className="p-8">
              <div className="mb-6">
                <label className="block text-zinc-400 text-sm font-bold mb-2">Editor's Picks "See All" Drive Link</label>
                <div className="flex gap-2">
                  <input type="text" placeholder="https://drive.google.com/..." value={formData.editorsPicksLink || ''} onChange={e => setFormData({...formData, editorsPicksLink: e.target.value})} className="flex-1 w-full p-3 bg-[#0f172a] border border-zinc-700 rounded-xl text-white focus:outline-none focus:border-[#00b87c]" />
                  {formData.editorsPicksLink && (
                    <button
                      type="button"
                      onClick={() => setFormData({...formData, editorsPicksLink: ''})}
                      className="bg-[#d32f2f] hover:bg-red-600 text-white p-3 rounded-xl flex items-center justify-center transition-colors"
                      title="Clear Link"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="mb-8">
                <label className="flex items-center text-white cursor-pointer group">
                  <div className={`w-12 h-6 rounded-full p-1 transition-colors ${formData.showExecutiveBoard !== false ? 'bg-[#00b87c]' : 'bg-zinc-700'} mr-4 flex`}>
                    <div className={`w-4 h-4 bg-white rounded-full transition-transform ${formData.showExecutiveBoard !== false ? 'translate-x-6' : ''}`}></div>
                  </div>
                  <input type="checkbox" checked={formData.showExecutiveBoard !== false} onChange={e => setFormData({...formData, showExecutiveBoard: e.target.checked})} className="hidden" /> 
                  <span className="font-bold">Show Executive Board section</span>
                </label>
              </div>
              <button type="submit" className={`px-6 py-2.5 font-bold rounded-lg transition-colors shadow-lg ${isUploading ? 'bg-zinc-600 text-zinc-400 cursor-not-allowed' : 'bg-[#00b87c] text-white hover:bg-[#00a36d] shadow-[#00b87c]/20'}`} disabled={isUploading}>Save Settings</button>
            </form>
          ) : activeTab === 'dashboard' ? (
            <div className="p-8 text-center text-zinc-400 py-20">
              Dashboard Overview components will be built here in Phase 2
            </div>

          ) : activeTab === 'hero' ? (
            <AdminHeroEditor 
              formData={formData} 
              setFormData={setFormData} 
              handleSave={handleSave} 
              isUploading={isUploading} 
              handleImageUpload={handleImageUpload} 
            />
          ) : activeTab === 'schedule' ? (
            <AdminScheduleEditor 
              formData={formData} 
              setFormData={setFormData} 
              handleSave={handleSave} 
              isUploading={isUploading} 
              handleImageUpload={handleImageUpload} 
            />
          ) : activeTab === 'leaders' && editingItem ? (
            <AdminLeaderEditor 
              formData={formData} 
              setFormData={setFormData} 
              handleSave={handleSave} 
              isUploading={isUploading} 
              handleImageUpload={handleImageUpload}
              onCancel={() => setEditingItem(null)}
            />
          ) : activeTab === 'leaders' && !editingItem ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {(data.leaders || []).map(leader => (
                <div key={leader._id} className="bg-[#0f172a] border border-zinc-800 rounded-xl overflow-hidden flex flex-col hover:border-[#00b87c] transition-colors shadow-lg">
                  <div className="h-56 bg-zinc-900 relative group">
                    {leader.imageUrl ? (
                      <img src={leader.imageUrl} alt={leader.name} className="w-full h-full object-cover filter grayscale group-hover:grayscale-0 transition-all duration-500" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600"><UserIcon size={48} /></div>
                    )}
                    <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded border border-zinc-700">
                      Order: {leader.displayOrder}
                    </div>
                  </div>
                  <div className="p-5 flex flex-col flex-1 bg-white">
                    <h3 className="font-f1-font font-bold text-zinc-900 tracking-wide truncate">{leader.name}</h3>
                    <p className="text-sm text-zinc-500 mb-4 truncate font-medium">{leader.role}</p>
                    <div className="mt-auto flex justify-between items-center pt-4 border-t border-zinc-200">
                      <button onClick={() => openForm(leader)} className="text-[#3b82f6] hover:text-blue-500 font-bold text-sm flex items-center gap-1.5 transition-colors"><Edit size={16} /> Edit</button>
                      <button onClick={() => handleDelete(leader._id)} className="text-red-500 hover:text-red-600 font-bold text-sm flex items-center gap-1.5 transition-colors"><Trash2 size={16} /> Delete</button>
                    </div>
                  </div>
                </div>
              ))}
              {(!data.leaders || data.leaders.length === 0) && (
                <div className="col-span-full py-20 text-center text-zinc-500">No leaders found. Click "Add New" to create one.</div>
              )}
            </div>
          ) : activeTab === 'editorials' && editingItem ? (
            <AdminEditorialEditor 
              formData={formData} 
              setFormData={setFormData} 
              handleSave={handleSave} 
              isUploading={isUploading} 
              handleImageUpload={handleImageUpload}
              onCancel={() => setEditingItem(null)}
            />
          ) : activeTab === 'editorials' && !editingItem ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {(data.editorials || []).map((article, idx) => {
                const isWide = (idx % 6 === 0) || (idx % 6 === 5);
                return (
                  <div 
                    key={article._id} 
                    className={`relative overflow-hidden rounded-3xl group shadow-2xl border border-zinc-800 hover:border-zinc-500 transition-colors ${
                      isWide ? 'lg:col-span-2' : 'lg:col-span-1'
                    } h-[300px]`}
                  >
                    {article.imageUrl ? (
                      <img 
                        src={article.imageUrl} 
                        alt={article.title} 
                        className="absolute inset-0 w-full h-full object-cover filter grayscale group-hover:grayscale-0 transition-all duration-700 group-hover:scale-105" 
                      />
                    ) : (
                      <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-zinc-900 text-zinc-600">
                        <span className="text-xs font-bold tracking-widest uppercase">No Image</span>
                      </div>
                    )}
                    
                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent opacity-90 group-hover:opacity-100 transition-opacity duration-500"></div>
                    
                    <div className="absolute top-4 right-4 z-20 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 transform translate-y-2 group-hover:translate-y-0">
                      <button onClick={() => openForm(article)} className="bg-blue-600/90 text-white p-2.5 rounded-full hover:bg-blue-500 shadow-lg backdrop-blur" title="Edit">
                        <Edit size={14} />
                      </button>
                      <button onClick={() => handleDelete(article._id)} className="bg-red-600/90 text-white p-2.5 rounded-full hover:bg-red-500 shadow-lg backdrop-blur" title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="absolute top-4 left-4 z-20 flex gap-2 flex-col items-start">
                      {article.isEditorsPick && (
                        <div className="bg-f1-red text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full shadow-lg">
                          Editor's Pick
                        </div>
                      )}
                      <div className="bg-black/60 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded border border-zinc-700 shadow-lg">
                        {article.category || 'Category'}
                      </div>
                    </div>

                    <div className="absolute bottom-0 left-0 p-6 w-full z-10 flex flex-col justify-end transform translate-y-1 group-hover:translate-y-0 transition-transform duration-500">
                      <h3 className="font-f1-font text-white text-base sm:text-lg font-bold uppercase tracking-wider drop-shadow-md line-clamp-2">
                        {article.title}
                      </h3>
                      <p className="text-zinc-300 text-xs tracking-wide mt-2 line-clamp-2 font-medium">
                        {article.excerpt}
                      </p>
                    </div>
                  </div>
                );
              })}
              {(!data.editorials || data.editorials.length === 0) && (
                <div className="col-span-full py-20 text-center text-zinc-500">No editorials found. Click "Add New" to create one.</div>
              )}
            </div>
          ) : activeTab === 'partners' && editingItem ? (
            <AdminPartnerEditor 
              formData={formData} 
              setFormData={setFormData} 
              handleSave={handleSave} 
              isUploading={isUploading} 
              handleImageUpload={handleImageUpload}
              onCancel={() => setEditingItem(null)}
            />
          ) : activeTab === 'partners' && !editingItem ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
              {(data.partners || []).map(partner => (
                <div key={partner._id} className={`bg-[#0f0a0a] border ${partner.isActive !== false ? 'border-zinc-800 hover:border-[#00b87c]' : 'border-red-900/50 hover:border-red-500'} rounded-2xl overflow-hidden flex flex-col transition-colors shadow-lg relative group h-[200px] flex items-center justify-center p-8 ${partner.isActive === false ? 'opacity-50 grayscale' : ''}`}>
                  {partner.imageUrl ? (
                    <img src={partner.imageUrl} alt={partner.name} className="max-w-full max-h-full object-contain filter hover:brightness-125 transition-all duration-300" />
                  ) : (
                    <div className="text-zinc-600 font-bold uppercase tracking-widest text-sm text-center">No Logo</div>
                  )}
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${partner.isActive !== false ? 'bg-[#00b87c]' : 'bg-red-500'} shadow-[0_0_8px_rgba(0,0,0,0.5)]`}></div>
                  </div>
                  <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur text-white text-[10px] font-bold px-2 py-1 rounded border border-zinc-700">
                    Order: {partner.displayOrder || 0}
                  </div>
                  
                  <div className="absolute inset-0 bg-black/85 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center gap-4">
                    <span className="text-white font-bold text-lg text-center px-2">{partner.name}</span>
                    <div className="flex gap-3">
                      <button onClick={() => openForm(partner)} className="bg-[#3b82f6] text-white p-3 rounded-full hover:bg-blue-500 transition-colors shadow-lg"><Edit size={16} /></button>
                      <button onClick={() => handleDelete(partner._id)} className="bg-red-500 text-white p-3 rounded-full hover:bg-red-500 transition-colors shadow-lg"><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              ))}
              {(!data.partners || data.partners.length === 0) && (
                <div className="col-span-full py-20 text-center text-zinc-500">No partners found. Click "Add New" to create one.</div>
              )}
            </div>
          ) : activeTab === 'event' && editingItem ? (
            <AdminEventEditor 
              formData={formData} 
              setFormData={setFormData} 
              handleSave={handleSave} 
              isUploading={isUploading} 
              handleImageUpload={handleImageUpload}
              onCancel={() => setEditingItem(null)}
              token={token}
              eventsCount={(data.event || []).length}
              onVenueBannerChange={(eventId, isBanner) => {
                setData(prev => ({
                  ...prev,
                  event: (prev.event || []).map(ev => ({
                    ...ev,
                    isVenueBanner: isBanner ? ev._id === eventId : (ev._id === eventId ? false : ev.isVenueBanner)
                  }))
                }));
                window.dispatchEvent(new CustomEvent('venue-banner-updated'));
              }}
            />
          ) : activeTab === 'event' && !editingItem ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {(data.event || []).map(event => {
                const isSingleEvent = (data.event || []).length === 1;
                const isBanner = event.isVenueBanner || isSingleEvent;
                const hasCustomLayout = !!(event.ticketTemplateUrl || event.psdUrl);

                return (
                  <div key={event._id} className={`w-full aspect-[4/5] bg-zinc-900 border ${event.isActive !== false ? 'border-zinc-800 hover:border-[#00b87c]' : 'border-red-900/50 hover:border-red-500'} rounded-2xl overflow-hidden relative shadow-lg group ${event.isActive === false ? 'opacity-60 grayscale' : ''}`}>
                    {event.posterUrl ? (
                      <img src={event.posterUrl} alt={event.title} className="absolute inset-0 w-full h-full object-cover opacity-80 filter hover:brightness-110 transition-all duration-500" />
                    ) : (
                      <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center text-zinc-600 bg-zinc-900">
                        <span className="text-xs font-bold tracking-widest uppercase">No Poster</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent"></div>
                    
                    <div className="absolute top-3 left-3 flex flex-col gap-1.5 z-10">
                      <div className="bg-f1-red text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded shadow-lg self-start">
                        {event.eventCode || 'Code'}
                      </div>
                      {isBanner && (
                        <div className="bg-amber-500 text-black text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded shadow-lg flex items-center gap-1 self-start">
                          <Star size={10} className="fill-black" /> Venue Banner
                        </div>
                      )}
                      {hasCustomLayout && (
                        <div className="bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shadow-lg flex items-center gap-1 self-start">
                          <Layers size={10} /> PSD Layout
                        </div>
                      )}
                    </div>

                    <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                      <div className={`w-2.5 h-2.5 rounded-full ${event.isActive !== false ? 'bg-[#00b87c]' : 'bg-red-500'} shadow-[0_0_8px_rgba(0,0,0,0.5)]`}></div>
                    </div>

                    <div className="absolute bottom-0 left-0 p-5 w-full flex flex-col justify-end transform translate-y-2 group-hover:translate-y-0 transition-transform duration-500 z-10">
                      <h3 className="font-f1-font text-white text-lg font-bold uppercase tracking-wider drop-shadow-md leading-tight mb-2 line-clamp-2">
                        {event.title}
                      </h3>
                      <div className="flex flex-col gap-1 text-xs text-zinc-300 font-medium opacity-80 group-hover:opacity-100 transition-opacity">
                        <div className="flex items-center gap-1.5"><Calendar size={12} className="text-[#00b87c]" /> {event.dateRange}</div>
                        <div className="flex items-center gap-1.5"><MapPin size={12} className="text-[#00b87c]" /> <span className="truncate">{event.location}</span></div>
                      </div>
                    </div>
                    
                    <div className="absolute inset-0 bg-black/40 backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center gap-3 z-20 p-4">
                      {(!isBanner && (data.event || []).length > 1) && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleSetVenueBanner(event._id); }} 
                          className="bg-amber-500 hover:bg-amber-400 text-black px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shadow-lg flex items-center gap-1.5 transform hover:scale-105"
                          title="Show this event's venue in the navbar banner"
                        >
                          <Star size={13} className="fill-black" /> Set as Venue Banner
                        </button>
                      )}
                      <div className="flex gap-3">
                        <button onClick={() => openForm(event)} className="bg-[#3b82f6] text-white p-3 rounded-full hover:bg-blue-500 transition-colors shadow-lg" title="Edit Event"><Edit size={20} /></button>
                        <button onClick={() => handleDelete(event._id)} className="bg-red-500 text-white p-3 rounded-full hover:bg-red-500 transition-colors shadow-lg" title="Delete Event"><Trash2 size={20} /></button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {(!data.event || data.event.length === 0) && (
                <div className="col-span-full py-20 text-center text-zinc-500">No events found. Click "Add New" to create one.</div>
              )}
            </div>
          ) : activeTab === 'photopea' ? (
            <PhotopeaStudio token={token} />
          ) : (activeTab === 'orders' || activeTab === 'transactions') ? (
            <AdminTicketEditor 
              activeTab={activeTab}
              data={data[activeTab] || []} 
              setData={(newData) => setData(prev => ({ ...prev, [activeTab]: newData }))} 
              token={token} 
              events={data.event || []}
            />
          ) : activeTab === 'whatsapp' ? (
            <WhatsAppAuthModal token={token} onBack={() => setActiveTab('dashboard')} />
          ) : activeTab === 'leaderboard' ? (
            <div className="bg-[#0f172a] rounded-xl overflow-x-auto shadow-lg border border-zinc-800">
              <table className="w-full text-left border-collapse whitespace-nowrap min-w-[600px]">
                <thead className="bg-[#1e293b] border-b border-zinc-800">
                  <tr>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider">Rank</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider">Seller</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider">Role</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider text-right">Tickets Sold</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider text-right">Revenue</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {(data.leaderboard || []).map((seller, index) => (
                    <tr key={seller._id} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="p-5 text-white font-bold text-lg">
                        #{index + 1}
                      </td>
                      <td className="p-5">
                        <div className="font-bold text-white">{seller.name}</div>
                        <div className="text-sm text-zinc-500">{seller.email}</div>
                      </td>
                      <td className="p-5">
                        <span className={`px-2 py-1 rounded text-xs font-bold tracking-wider capitalize ${seller.role === 'admin' ? 'bg-[#3b82f6]/10 text-[#3b82f6]' : 'bg-[#00b87c]/10 text-[#00b87c]'}`}>
                          {seller.role}
                        </span>
                      </td>
                      <td className="p-5 text-right font-bold text-white text-lg">
                        {seller.totalTicketsSold}
                      </td>
                      <td className="p-5 text-right font-bold text-[#00b87c]">
                        KES {seller.totalRevenue?.toLocaleString()}
                      </td>
                      <td className="p-5 text-center">
                        <button 
                          onClick={() => setSelectedSeller(seller)}
                          className="text-[#00b87c] hover:text-[#00a36e] transition-colors p-1.5 rounded-md hover:bg-[#00b87c]/10"
                        >
                          <Eye className="w-5 h-5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(!data.leaderboard || data.leaderboard.length === 0) && (
                    <tr><td colSpan="6" className="p-10 text-center text-zinc-500">No sales data found.</td></tr>
                  )}
                </tbody>
              </table>

              {selectedSeller && (() => {
                const tierCounts = {};
                (selectedSeller.soldTickets || []).forEach(ticket => {
                  if (tierCounts[ticket.name]) tierCounts[ticket.name].quantity += ticket.quantity;
                  else tierCounts[ticket.name] = { quantity: ticket.quantity, price: ticket.price };
                });

                return (
                  <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-[#0f172a] w-full max-w-2xl h-full border-l border-zinc-800 shadow-2xl overflow-hidden animate-in slide-in-from-right duration-300 flex flex-col">
                      <div className="flex justify-between items-center p-6 border-b border-zinc-800 shrink-0">
                        <h3 className="text-xl font-bold text-white">Sales Breakdown</h3>
                        <button onClick={() => setSelectedSeller(null)} className="text-zinc-400 hover:text-white transition-colors">
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                      
                      <div className="p-6 space-y-6 overflow-y-auto flex-1">
                        {/* Seller Information */}
                        <div className="bg-[#1e293b]/50 rounded-xl p-6 border border-zinc-800/50">
                          <div className="flex justify-between items-center mb-6">
                            <h4 className="text-white font-bold text-lg uppercase">Seller Information</h4>
                          </div>
                          
                          <div className="flex items-start gap-4">
                            <div className="w-12 h-12 rounded-full bg-[#00b87c] flex items-center justify-center text-white shrink-0">
                              <UserIcon className="w-6 h-6" />
                            </div>
                            <div>
                              <h5 className="text-white font-bold text-lg">{selectedSeller.name}</h5>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-zinc-400 text-sm">{selectedSeller.email}</span>
                                <button className="text-zinc-500 hover:text-white bg-zinc-800 p-1 rounded-md"><Copy className="w-3 h-3" /></button>
                              </div>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-zinc-400 text-sm">{selectedSeller.phone || 'N/A'}</span>
                                <button className="text-[#25D366] hover:text-[#1da851] bg-[#25D366]/10 p-1 rounded-md"><MessageCircle className="w-3 h-3" /></button>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Items */}
                        <div className="bg-[#1e293b]/50 rounded-xl p-6 border border-zinc-800/50">
                          <h4 className="text-white font-bold text-lg uppercase mb-6">Items ({selectedSeller.totalTicketsSold || 0})</h4>
                          <div className="space-y-4">
                            {Object.entries(tierCounts).map(([tierName, details]) => (
                              <div key={tierName} className="flex gap-4 p-4 bg-zinc-800/30 rounded-lg border border-zinc-700/50">
                                <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center shrink-0">
                                  <Ticket className="w-8 h-8 text-zinc-300" />
                                </div>
                                <div className="flex-1 flex flex-col justify-between">
                                  <div className="flex justify-between items-start">
                                    <div>
                                      <h5 className="text-white font-bold">{tierName}</h5>
                                      <p className="text-sm text-zinc-400 mt-1">Event Ticket</p>
                                    </div>
                                    <div className="bg-zinc-800 text-zinc-300 text-xs px-2 py-1 rounded">Qty {details.quantity}</div>
                                  </div>
                                  <div className="flex justify-between items-end mt-2">
                                    <span className="text-sm text-zinc-500">KSh {details.price.toLocaleString()} each</span>
                                    <span className="text-white font-bold font-mono">KSh {(details.quantity * details.price).toLocaleString()}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        
                        <div className="flex justify-between items-center p-6 border border-zinc-800/50 bg-[#1e293b]/30 rounded-xl font-bold">
                          <span className="text-zinc-300">Total Revenue Generated</span>
                          <span className="text-[#00b87c] text-2xl font-mono">KSh {selectedSeller.totalRevenue?.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : activeTab === 'users' && editingItem ? (
            <AdminUserEditor 
              formData={formData} 
              setFormData={setFormData} 
              handleSave={handleSave} 
              isUploading={isUploading} 
              handleImageUpload={handleImageUpload}
              onCancel={() => setEditingItem(null)}
            />
          ) : activeTab === 'users' && !editingItem ? (
            <div className="bg-[#0f172a] rounded-xl overflow-x-auto shadow-lg border border-zinc-800" data-hmr-trigger="true">
              <table className="w-full text-left border-collapse whitespace-nowrap min-w-[800px]">
                <thead className="bg-[#1e293b] border-b border-zinc-800">
                  <tr>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider">User Details</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider">Contact</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider">Status</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider">Role</th>
                    <th className="p-5 text-xs font-bold uppercase text-zinc-400 tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {(data.users || []).map(user => (
                    <tr key={user._id} className="hover:bg-zinc-800/30 transition-colors group">
                      <td className="p-5">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-full bg-zinc-800 overflow-hidden border border-zinc-700 shrink-0">
                            {user.avatar ? (
                              <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-500 font-bold">
                                {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-white group-hover:text-[#00b87c] transition-colors">{user.name}</div>
                            <div className="text-sm text-zinc-500">{user.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-5 text-sm text-zinc-400">
                        <div>{user.phone || 'N/A'}</div>
                        <div className="text-xs text-zinc-500 truncate max-w-[150px]">{user.address || 'No address'}</div>
                      </td>
                      <td className="p-5">
                        <span className={`px-2 py-1 rounded text-xs font-bold tracking-wider ${user.status === 'Inactive' ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 'bg-[#00b87c]/10 text-[#00b87c] border border-[#00b87c]/20'}`}>
                          {user.status || 'Active'}
                        </span>
                      </td>
                      <td className="p-5">
                        <button 
                          onClick={() => handleToggleRole(user)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold tracking-wider capitalize transition-all border ${user.role === 'admin' ? 'bg-[#3b82f6]/10 text-[#3b82f6] border-[#3b82f6]/30 hover:bg-[#3b82f6]/20' : user.role === 'scanner' ? 'bg-[#00b87c]/10 text-[#00b87c] border-[#00b87c]/30 hover:bg-[#00b87c]/20' : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700 hover:text-white'}`}
                        >
                          {user.role || 'user'}
                        </button>
                      </td>
                      <td className="p-5">
                        <div className="flex items-center justify-end gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => openForm(user)} className="bg-zinc-800 hover:bg-[#3b82f6] text-zinc-400 hover:text-white p-2 rounded-lg transition-colors shadow-sm" title="Edit">
                            <Edit size={16} />
                          </button>
                          <button onClick={() => handleDelete(user._id)} className="bg-zinc-800 hover:bg-red-500 text-zinc-400 hover:text-white p-2 rounded-lg transition-colors shadow-sm" title="Delete">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {(!data.users || data.users.length === 0) && (
                    <tr><td colSpan="5" className="p-10 text-center text-zinc-500">No users found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-zinc-950">
                <tr>
                  <th className="p-4 text-xs font-bold uppercase text-zinc-500">Name / Title</th>
                  <th className="p-4 text-xs font-bold uppercase text-zinc-500">Details</th>
                  <th className="p-4 text-xs font-bold uppercase text-zinc-500 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(data[activeTab] || []).map(item => (
                  <tr key={item._id} className="border-t border-zinc-800 hover:bg-zinc-800/50">
                    <td className="p-4 font-bold">{item.name || item.title || item.eventCode}</td>
                    <td className="p-4 text-sm text-zinc-400">
                      {activeTab === 'hero' && formData?.mediaType}
                      {activeTab === 'schedule' && `${item.sessions?.length || 0} sessions`}
                      {activeTab === 'partners' && <img src={item.imageUrl} alt="logo" className="h-6 object-contain bg-zinc-800 p-1" />}
                      {activeTab === 'leaders' && item.role}
                      {activeTab === 'editorials' && item.category}
                    </td>
                    <td className="p-4 flex items-center justify-end gap-6">
                      <button onClick={() => openForm(item)} className="text-[#3b82f6] hover:text-blue-400 transition-colors" title="Edit">
                        <Edit size={20} />
                      </button>
                      <button onClick={() => handleDelete(item._id)} className="text-[#ff6b6b] hover:text-red-400 transition-colors" title="Delete">
                        <Trash2 size={20} />
                      </button>
                    </td>
                  </tr>
                ))}
                {(!data[activeTab] || data[activeTab].length === 0) && (
                  <tr><td colSpan="3" className="p-8 text-center text-zinc-500">No {activeTab} found.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      {editingItem && activeTab !== 'hero' && activeTab !== 'schedule' && activeTab !== 'leaders' && activeTab !== 'editorials' && activeTab !== 'partners' && activeTab !== 'event' && activeTab !== 'users' && renderForm()}
    </AdminLayout>
  );
};

export default Admin;
