import {useEffect, useState, type FormEvent} from 'react';
import {AlertOctagon, AlertTriangle, Fuel, Plus, Wrench} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {Button, Card, Input, Modal, PageHeader, Select, SummaryCard} from '../../components/ui';
import {UserRole} from '../../types/auth';
import {schedulingFleetService} from './service';
import type {
  BreakdownReport,
  BreakdownSeverity,
  FleetVehicleCategory,
  FuelLog,
  FuelType,
  MaintenanceRecord,
  Vehicle,
  VehicleReminder,
  VehicleStatus,
} from './types';

const STATUS_BADGE: Record<VehicleStatus, string> = {
  available: 'bg-[#DCFCE7] text-[#166534]',
  booked: 'bg-[#E0E7FF] text-[#3730A3]',
  in_use: 'bg-[#F3E8FF] text-[#6B21A8]',
  under_maintenance: 'bg-[#FEF3C7] text-[#92400E]',
  breakdown: 'bg-[#FEE2E2] text-[#991B1B]',
  inactive: 'bg-[#F3F4F6] text-[#4B5563]',
};

export function VehiclesPage() {
  const {user} = useAuth();
  const canManage = user?.role === UserRole.ADMIN_OWNER || user?.role === UserRole.OFFICE_STAFF;

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [reminders, setReminders] = useState<VehicleReminder[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
  const [breakdowns, setBreakdowns] = useState<BreakdownReport[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add vehicle modal
  const [showAdd, setShowAdd] = useState(false);
  const [regNo, setRegNo] = useState('');
  const [model, setModel] = useState('');
  const [category, setCategory] = useState<FleetVehicleCategory>('car');
  const [fuelType, setFuelType] = useState<FuelType>('petrol');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [pucExpiry, setPucExpiry] = useState('');

  // Maintenance form
  const [maintTitle, setMaintTitle] = useState('');
  const [maintDate, setMaintDate] = useState('');
  const [maintCost, setMaintCost] = useState('0');
  const [maintType, setMaintType] = useState('scheduled_service');
  const [markUnderMaint, setMarkUnderMaint] = useState(false);

  // Fuel form
  const [fuelDate, setFuelDate] = useState('');
  const [fuelLiters, setFuelLiters] = useState('');
  const [fuelCost, setFuelCost] = useState('');

  // Breakdown modal
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [bdSeverity, setBdSeverity] = useState<BreakdownSeverity>('high');
  const [bdDesc, setBdDesc] = useState('');
  const [bdLocation, setBdLocation] = useState('');

  const loadFleet = async () => {
    const [vList, remList, bdList] = await Promise.all([
      schedulingFleetService.listVehicles(),
      schedulingFleetService.getVehicleReminders(45),
      schedulingFleetService.listBreakdowns(),
    ]);
    setVehicles(vList);
    setReminders(remList);
    setBreakdowns(bdList);
    const active = selected ? vList.find((v) => v.id === selected.id) || vList[0] || null : vList[0] || null;
    setSelected(active);
    if (active) {
      const [m, f] = await Promise.all([
        schedulingFleetService.listMaintenance(active.id),
        schedulingFleetService.listFuelLogs(active.id),
      ]);
      setMaintenance(m);
      setFuelLogs(f);
    }
  };

  useEffect(() => {
    void loadFleet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectVehicle = async (v: Vehicle) => {
    setSelected(v);
    const [m, f] = await Promise.all([
      schedulingFleetService.listMaintenance(v.id),
      schedulingFleetService.listFuelLogs(v.id),
    ]);
    setMaintenance(m);
    setFuelLogs(f);
  };

  const handleAddVehicle = async (e: FormEvent) => {
    e.preventDefault();
    await schedulingFleetService.createVehicle({
      registration_number: regNo.trim(),
      model: model.trim(),
      category,
      fuel_type: fuelType,
      insurance_expiry_date: insuranceExpiry || null,
      puc_expiry_date: pucExpiry || null,
    });
    setShowAdd(false);
    setRegNo('');
    setModel('');
    setFeedback('Vehicle added to fleet.');
    await loadFleet();
  };

  const handleAddMaintenance = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await schedulingFleetService.addMaintenance(selected.id, {
      record_type: maintType,
      title: maintTitle,
      service_date: maintDate,
      cost_inr: Number(maintCost) || 0,
      mark_vehicle_under_maintenance: markUnderMaint,
    });
    setMaintTitle('');
    setMaintDate('');
    setMaintCost('0');
    setFeedback('Maintenance record saved.');
    await loadFleet();
  };

  const handleAddFuel = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await schedulingFleetService.addFuelLog(selected.id, {
      fuel_date: fuelDate,
      liters: Number(fuelLiters),
      cost_inr: Number(fuelCost),
    });
    setFuelDate('');
    setFuelLiters('');
    setFuelCost('');
    setFeedback('Fuel expense logged.');
    await loadFleet();
  };

  const handleReportBreakdown = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const report = await schedulingFleetService.reportBreakdown(selected.id, {
      severity: bdSeverity,
      description: bdDesc,
      location: bdLocation || undefined,
    });
    setShowBreakdown(false);
    setBdDesc('');
    setBdLocation('');
    setFeedback(
      `Breakdown reported. ${report.affected_bookings_count} future booking(s) flagged with replacement proposals.`,
    );
    await loadFleet();
  };

  const handleApproveProposal = async (proposalId: string) => {
    await schedulingFleetService.approveReassignment(proposalId);
    setFeedback('Replacement vehicle approved and notifications sent.');
    await loadFleet();
  };

  const handleResolveBreakdown = async (reportId: string) => {
    await schedulingFleetService.resolveBreakdown(reportId, 'available');
    setFeedback('Breakdown resolved and vehicle marked available.');
    await loadFleet();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Fleet & Maintenance"
        title="Vehicles, Servicing & Breakdowns"
        description="Track fleet status, insurance/PUC expiry reminders, servicing history, fuel expenses, and breakdown reassignments."
        actions={
          canManage ? (
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowAdd(true)}>
              Add vehicle
            </Button>
          ) : undefined
        }
      />

      {feedback && (
        <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]">
          {feedback}
        </div>
      )}

      {reminders.length > 0 && (
        <Card className="border-[#FCD34D] bg-[#FFFBEB]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309] mt-0.5" />
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[#92400E]">Upcoming &amp; Overdue Expiry Reminders</p>
              <div className="flex flex-wrap gap-2">
                {reminders.map((r, i) => (
                  <span
                    key={`${r.vehicle_id}-${r.reminder_type}-${i}`}
                    className={`rounded-full px-2.5 py-0.5 font-medium ${
                      r.is_overdue ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {r.registration_number} · {r.reminder_type.toUpperCase()} ({r.expiry_date})
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-3">
          {vehicles.length === 0 ? (
            <Card className="p-6 text-sm text-[#6E5780]">No vehicles in fleet yet.</Card>
          ) : (
            vehicles.map((v) => (
              <Card
                key={v.id}
                padding="sm"
                className={`cursor-pointer transition-colors ${
                  selected?.id === v.id ? 'border-[#6E3481] bg-[#FAF7FC]' : 'hover:border-[#A569BD]'
                }`}
                onClick={() => void handleSelectVehicle(v)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#2A1438] font-mono">{v.registration_number}</p>
                    <p className="text-xs text-[#5F4770] mt-0.5 capitalize">
                      {v.model} · {v.category.replace('_', ' ')} · {v.fuel_type}
                    </p>
                    <p className="text-[11px] text-[#7E668F] mt-1">
                      Ins: {v.insurance_expiry_date || '—'} · PUC: {v.puc_expiry_date || '—'}
                    </p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${STATUS_BADGE[v.status]}`}>
                    {v.status.replace('_', ' ')}
                  </span>
                </div>
              </Card>
            ))
          )}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {!selected ? (
            <Card className="p-8 text-sm text-[#6E5780]">Select a vehicle to manage maintenance, fuel, and breakdowns.</Card>
          ) : (
            <>
              <SummaryCard
                title={`${selected.registration_number} · ${selected.model}`}
                subtitle={`Odometer: ${selected.odometer_km} km · Next service: ${selected.next_service_due_date || 'Not set'}`}
                action={
                  <Button
                    size="sm"
                    variant="danger"
                    leftIcon={<AlertOctagon className="h-3.5 w-3.5" />}
                    onClick={() => setShowBreakdown(true)}
                  >
                    Report breakdown
                  </Button>
                }
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#48235C]">
                      <Wrench className="h-3.5 w-3.5" /> Maintenance History
                    </h3>
                    {maintenance.length === 0 ? (
                      <p className="text-xs text-[#7E668F]">No maintenance logs.</p>
                    ) : (
                      maintenance.map((m) => (
                        <div key={m.id} className="rounded border border-[#E8DDF0] p-2.5 text-xs">
                          <div className="font-medium text-[#2A1438]">{m.title}</div>
                          <div className="text-[#5F4770]">
                            {m.service_date} · ₹{m.cost_inr} · {m.record_type.replace('_', ' ')}
                          </div>
                        </div>
                      ))
                    )}
                    {canManage && (
                      <form onSubmit={handleAddMaintenance} className="space-y-2 pt-2 border-t border-[#EFE7F5]">
                        <Input label="Title" required value={maintTitle} onChange={(e) => setMaintTitle(e.target.value)} placeholder="10,000 km service" />
                        <div className="grid grid-cols-2 gap-2">
                          <Input label="Date" type="date" required value={maintDate} onChange={(e) => setMaintDate(e.target.value)} />
                          <Input label="Cost (INR)" type="number" value={maintCost} onChange={(e) => setMaintCost(e.target.value)} />
                        </div>
                        <Select
                          label="Type"
                          value={maintType}
                          onChange={(e) => setMaintType(e.target.value)}
                          options={[
                            {value: 'scheduled_service', label: 'Scheduled service'},
                            {value: 'repair', label: 'Repair'},
                            {value: 'inspection', label: 'Inspection'},
                          ]}
                        />
                        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                          <input type="checkbox" checked={markUnderMaint} onChange={(e) => setMarkUnderMaint(e.target.checked)} className="accent-[#6E3481]" />
                          Mark vehicle under maintenance
                        </label>
                        <Button type="submit" size="sm" variant="secondary">Log service</Button>
                      </form>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#48235C]">
                      <Fuel className="h-3.5 w-3.5" /> Fuel Expenses
                    </h3>
                    {fuelLogs.length === 0 ? (
                      <p className="text-xs text-[#7E668F]">No fuel entries logged.</p>
                    ) : (
                      fuelLogs.map((f) => (
                        <div key={f.id} className="rounded border border-[#E8DDF0] p-2.5 text-xs">
                          <div className="font-medium text-[#2A1438]">{f.liters} L · ₹{f.cost_inr}</div>
                          <div className="text-[#5F4770]">{f.fuel_date}</div>
                        </div>
                      ))
                    )}
                    <form onSubmit={handleAddFuel} className="space-y-2 pt-2 border-t border-[#EFE7F5]">
                      <Input label="Date" type="date" required value={fuelDate} onChange={(e) => setFuelDate(e.target.value)} />
                      <div className="grid grid-cols-2 gap-2">
                        <Input label="Liters" type="number" step="0.01" required value={fuelLiters} onChange={(e) => setFuelLiters(e.target.value)} />
                        <Input label="Cost (INR)" type="number" step="0.01" required value={fuelCost} onChange={(e) => setFuelCost(e.target.value)} />
                      </div>
                      <Button type="submit" size="sm" variant="secondary">Add fuel log</Button>
                    </form>
                  </div>
                </div>
              </SummaryCard>

              <SummaryCard title="Active & Past Breakdowns" subtitle="Approve suggested replacement vehicles without losing original booking history.">
                {breakdowns.length === 0 ? (
                  <p className="text-xs text-[#7E668F]">No breakdown reports.</p>
                ) : (
                  <div className="space-y-3">
                    {breakdowns.map((b) => (
                      <div key={b.id} className="rounded-lg border border-[#E8DDF0] p-3.5 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[#2A1438]">{b.vehicle_registration}</span>
                            <span className="text-[#991B1B] font-medium ml-2 uppercase text-[10px]">{b.severity}</span>
                            <p className="text-[#5F4770] mt-0.5">{b.description}</p>
                          </div>
                          {canManage && b.status !== 'resolved' && (
                            <Button size="sm" variant="outline" onClick={() => void handleResolveBreakdown(b.id)}>
                              Mark resolved
                            </Button>
                          )}
                        </div>
                        {b.proposals.length > 0 && (
                          <div className="space-y-1.5 border-t border-[#EFE7F5] pt-2">
                            {b.proposals.map((p) => (
                              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF7FC] rounded px-2.5 py-2">
                                <span>
                                  <strong>{p.booking_code}</strong> ({p.scheduled_date} {p.start_time?.slice(0, 5)}) →{' '}
                                  {p.proposed_vehicle_label || 'No automatic replacement found'}
                                </span>
                                {canManage && p.status === 'pending' && p.proposed_vehicle_id ? (
                                  <Button size="sm" onClick={() => void handleApproveProposal(p.id)}>
                                    Approve swap
                                  </Button>
                                ) : (
                                  <span className="capitalize text-[#5F4770]">{p.status}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </SummaryCard>
            </>
          )}
        </div>
      </div>

      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="Add Fleet Vehicle">
        <form onSubmit={handleAddVehicle} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Registration number" required value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder="MH12AB1234" />
            <Input label="Model" required value={model} onChange={(e) => setModel(e.target.value)} placeholder="Maruti Swift Dual-Control" />
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as FleetVehicleCategory)}
              options={[
                {value: 'car', label: 'Car'},
                {value: 'scooter', label: 'Scooter'},
                {value: 'two_wheeler', label: 'Two-Wheeler'},
                {value: 'simulator', label: 'Simulator'},
              ]}
            />
            <Select
              label="Fuel type"
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value as FuelType)}
              options={[
                {value: 'petrol', label: 'Petrol'},
                {value: 'diesel', label: 'Diesel'},
                {value: 'cng', label: 'CNG'},
                {value: 'electric', label: 'Electric'},
                {value: 'none', label: 'None'},
              ]}
            />
            <Input label="Insurance expiry" type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} />
            <Input label="PUC expiry" type="date" value={pucExpiry} onChange={(e) => setPucExpiry(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit">Add vehicle</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showBreakdown}
        onClose={() => setShowBreakdown(false)}
        title={`Report Breakdown · ${selected?.registration_number || ''}`}
        description="Marks the vehicle unavailable, identifies future bookings, and suggests replacement vehicles."
      >
        <form onSubmit={handleReportBreakdown} className="space-y-4">
          <Select
            label="Severity"
            value={bdSeverity}
            onChange={(e) => setBdSeverity(e.target.value as BreakdownSeverity)}
            options={[
              {value: 'low', label: 'Low'},
              {value: 'medium', label: 'Medium'},
              {value: 'high', label: 'High'},
              {value: 'critical', label: 'Critical'},
            ]}
          />
          <Input label="Location" value={bdLocation} onChange={(e) => setBdLocation(e.target.value)} placeholder="Near MG Road junction" />
          <Input label="Description" required minLength={5} value={bdDesc} onChange={(e) => setBdDesc(e.target.value)} placeholder="Clutch cable snapped, unsafe to drive" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowBreakdown(false)}>Cancel</Button>
            <Button type="submit" variant="danger">Submit breakdown report</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
