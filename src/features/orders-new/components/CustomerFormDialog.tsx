import React, { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddLocationAltIcon from '@mui/icons-material/AddLocationAlt';
import BusinessIcon from '@mui/icons-material/Business';
import CardMembershipIcon from '@mui/icons-material/CardMembership';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ForumIcon from '@mui/icons-material/Forum';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import SettingsSuggestIcon from '@mui/icons-material/SettingsSuggest';
import type { CustomerAddress, CustomerType, PosCustomer } from '../types/orderTypes';

export interface CustomerFormDialogProps {
  open: boolean;
  initialCustomer?: PosCustomer | null;
  onClose: () => void;
  onSave: (customer: PosCustomer) => { ok: boolean; error?: string };
}

const MAX_EXTRA_ADDRESSES = 5;

const ADDRESS_LABELS = ['Home', 'Office', 'Relative', 'Shop', 'Other'] as const;

export const CustomerFormDialog: React.FC<CustomerFormDialogProps> = ({
  open,
  initialCustomer,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [customerType, setCustomerType] = useState<CustomerType>('Regular');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [mapLink, setMapLink] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [additionalAddresses, setAdditionalAddresses] = useState<CustomerAddress[]>([]);

  const [companyName, setCompanyName] = useState('');
  const [gstNumber, setGstNumber] = useState('');

  const [communicationPreference, setCommunicationPreference] = useState('WhatsApp');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [internalComments, setInternalComments] = useState('');

  const [classification, setClassification] = useState('Regular Customer');
  const [customerStatus, setCustomerStatus] = useState('Active');
  const [serviceZone, setServiceZone] = useState('');

  const [membershipId, setMembershipId] = useState('');
  const [priceList, setPriceList] = useState('Standard');
  const [orderPreference, setOrderPreference] = useState('Laundry');
  const [marketingSource, setMarketingSource] = useState('Walk-in');
  const [defaultDiscountPercent, setDefaultDiscountPercent] = useState('0');
  const [referralCode, setReferralCode] = useState('');
  const [creditLimit, setCreditLimit] = useState('0.00');

  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(initialCustomer?.name ?? '');
    setPhone(initialCustomer?.phone ?? '');
    setCustomerType(initialCustomer?.customerType ?? 'Regular');
    setAddress(initialCustomer?.address ?? '');
    setCity(initialCustomer?.city ?? '');
    setPincode(initialCustomer?.pincode ?? '');
    setMapLink(initialCustomer?.mapLink ?? '');
    setAltPhone(initialCustomer?.altPhone ?? '');
    setEmail(initialCustomer?.email ?? '');
    setDob(initialCustomer?.dob ?? '');
    setAdditionalAddresses(initialCustomer?.additionalAddresses ?? []);

    setCompanyName(initialCustomer?.companyName ?? '');
    setGstNumber(initialCustomer?.gstNumber ?? '');

    setCommunicationPreference(initialCustomer?.communicationPreference ?? 'WhatsApp');
    setPreferredLanguage(initialCustomer?.preferredLanguage ?? 'English');
    setInternalComments(initialCustomer?.internalComments ?? '');

    setClassification(initialCustomer?.classification ?? 'Regular Customer');
    setCustomerStatus(initialCustomer?.customerStatus ?? 'Active');
    setServiceZone(initialCustomer?.serviceZone ?? '');

    setMembershipId(initialCustomer?.membershipId ?? '');
    setPriceList(initialCustomer?.priceList ?? 'Standard');
    setOrderPreference(initialCustomer?.orderPreference ?? 'Laundry');
    setMarketingSource(initialCustomer?.marketingSource ?? 'Walk-in');
    setDefaultDiscountPercent(String(initialCustomer?.defaultDiscountPercent ?? 0));
    setReferralCode(initialCustomer?.referralCode ?? '');
    setCreditLimit(
      initialCustomer?.creditLimit !== undefined
        ? initialCustomer.creditLimit.toFixed(2)
        : '0.00'
    );
    setError('');
  }, [initialCustomer, open]);

  const handleAddExtraAddress = (): void => {
    if (additionalAddresses.length >= MAX_EXTRA_ADDRESSES) return;
    setAdditionalAddresses((prev) => [
      ...prev,
      {
        id: `addr-${Date.now()}-${prev.length}`,
        label: prev.length === 0 ? 'Office' : prev.length === 1 ? 'Home' : 'Relative',
        addressLine: '',
        city: '',
        pincode: '',
        mapLink: '',
      },
    ]);
  };

  const handleUpdateExtraAddress = (
    id: string,
    field: keyof CustomerAddress,
    val: string
  ): void => {
    setAdditionalAddresses((prev) =>
      prev.map((a) => (a.id === id ? { ...a, [field]: val } : a))
    );
  };

  const handleRemoveExtraAddress = (id: string): void => {
    setAdditionalAddresses((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName || trimmedName.length > 60) {
      setError('Customer name is required (max 60 characters).');
      return;
    }
    if (!/^[0-9]{10}$/.test(trimmedPhone)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (altPhone.trim() && !/^[0-9]{10}$/.test(altPhone.trim())) {
      setError('Alternative phone number must be 10 digits.');
      return;
    }
    if (pincode.trim() && !/^[0-9]{6}$/.test(pincode.trim())) {
      setError('Primary pincode must be 6 digits.');
      return;
    }

    const cleanedExtra = additionalAddresses.filter((a) => a.addressLine.trim() !== '');
    const discountPct = Math.max(0, Math.min(100, Number(defaultDiscountPercent) || 0));
    const creditNum = Math.max(0, Number(creditLimit) || 0);

    const payload: PosCustomer = {
      name: trimmedName,
      phone: trimmedPhone,
      customerType,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      pincode: pincode.trim() || undefined,
      mapLink: mapLink.trim() || undefined,
      altPhone: altPhone.trim() || undefined,
      email: email.trim() || undefined,
      dob: dob || undefined,
      additionalAddresses: cleanedExtra.length > 0 ? cleanedExtra : undefined,
      companyName: companyName.trim() || undefined,
      gstNumber: gstNumber.trim() || undefined,
      communicationPreference,
      preferredLanguage,
      internalComments: internalComments.trim() || undefined,
      classification,
      customerStatus,
      serviceZone: serviceZone || undefined,
      membershipId: membershipId.trim() || undefined,
      priceList,
      orderPreference,
      marketingSource,
      defaultDiscountPercent: discountPct,
      referralCode: referralCode.trim() || undefined,
      creditLimit: creditNum,
    };

    const result = onSave(payload);
    if (!result.ok) {
      setError(result.error ?? 'Could not save customer.');
      return;
    }
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: 'divider',
          pb: 1.5,
        }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: 1.5,
              bgcolor: '#eef4ff',
              color: 'primary.main',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PersonAddIcon fontSize="small" />
          </Box>
          <Box>
            <Typography variant="h6" fontWeight={700} lineHeight={1.2}>
              {initialCustomer ? 'Edit Customer' : 'Add New Customer'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Manage profile, multiple delivery addresses, and service preferences
            </Typography>
          </Box>
        </Stack>
        <IconButton size="small" aria-label="Close" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent
          className="orders-new-scroll"
          sx={{ maxHeight: '72vh', overflowY: 'auto', p: 2.5 }}
        >
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}

            <Paper
              elevation={0}
              sx={{
                p: 2.25,
                borderRadius: 2.5,
                bgcolor: '#f5f9ff',
              }}
            >
              <Typography variant="subtitle2" fontWeight={700} color="#1976D2" sx={{ mb: 1.75 }}>
                Basic Information
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Customer Name"
                    required
                    fullWidth
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    slotProps={{
                      inputLabel: { shrink: true },
                      htmlInput: { maxLength: 60 },
                    }}
                    sx={{ bgcolor: '#ffffff', borderRadius: 2 }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Mobile Number"
                    required
                    fullWidth
                    placeholder="10-digit mobile"
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    slotProps={{
                      inputLabel: { shrink: true },
                      htmlInput: { maxLength: 10, inputMode: 'numeric' },
                    }}
                    sx={{ bgcolor: '#ffffff', borderRadius: 2 }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    select
                    label="Customer Type"
                    fullWidth
                    value={customerType}
                    onChange={(e) => setCustomerType(e.target.value as CustomerType)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ bgcolor: '#ffffff', borderRadius: 2 }}
                  >
                    <MenuItem value="Regular">Regular</MenuItem>
                    <MenuItem value="Walk-in">Walk-in</MenuItem>
                    <MenuItem value="On-Call">On-Call</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Alternative Phone No."
                    placeholder="Enter 10-digit number"
                    fullWidth
                    value={altPhone}
                    onChange={(e) =>
                      setAltPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ bgcolor: '#ffffff', borderRadius: 2 }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Email"
                    type="email"
                    placeholder="name@example.com"
                    fullWidth
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ bgcolor: '#ffffff', borderRadius: 2 }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Date of Birth"
                    type="date"
                    fullWidth
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ bgcolor: '#ffffff', borderRadius: 2 }}
                  />
                </Grid>
              </Grid>
            </Paper>

            <Accordion
              defaultExpanded
              elevation={0}
              sx={{
                borderRadius: '10px !important',
                bgcolor: '#ffffff',
                boxShadow: '0 2px 10px rgba(15, 23, 42, 0.05)',
                '&:before': { display: 'none' },
              }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <LocationOnOutlinedIcon sx={{ color: '#1976D2' }} fontSize="small" />
                  <Typography variant="subtitle2" fontWeight={700}>
                    Address Details
                  </Typography>
                  {additionalAddresses.length > 0 && (
                    <Chip
                      label={`+${additionalAddresses.length} extra`}
                      size="small"
                      color="primary"
                      variant="outlined"
                    />
                  )}
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Address Line"
                      placeholder="Enter address line"
                      fullWidth
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: { maxLength: 180 },
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="City"
                      placeholder="Enter city"
                      fullWidth
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Pincode"
                      placeholder="Enter 6-digit pincode"
                      fullWidth
                      value={pincode}
                      onChange={(e) =>
                        setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Map Link"
                      placeholder="https://maps.google.com/..."
                      fullWidth
                      value={mapLink}
                      onChange={(e) => setMapLink(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                </Grid>

                {additionalAddresses.length > 0 && (
                  <Stack spacing={1.5} sx={{ mt: 2 }}>
                    {additionalAddresses.map((addr, idx) => (
                      <Paper
                        key={addr.id}
                        variant="outlined"
                        sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'background.default' }}
                      >
                        <Stack
                          direction="row"
                          justifyContent="space-between"
                          alignItems="center"
                          sx={{ mb: 1 }}
                        >
                          <Typography variant="caption" fontWeight={700} color="primary.main">
                            Additional Address #{idx + 1}
                          </Typography>
                          <IconButton
                            size="small"
                            color="error"
                            aria-label="Remove address"
                            onClick={() => handleRemoveExtraAddress(addr.id)}
                          >
                            <DeleteOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                        <Grid container spacing={1.25}>
                          <Grid size={{ xs: 12, sm: 3 }}>
                            <TextField
                              select
                              label="Label"
                              fullWidth
                              size="small"
                              value={addr.label}
                              onChange={(e) =>
                                handleUpdateExtraAddress(addr.id, 'label', e.target.value)
                              }
                            >
                              {ADDRESS_LABELS.map((lbl) => (
                                <MenuItem key={lbl} value={lbl}>
                                  {lbl}
                                </MenuItem>
                              ))}
                            </TextField>
                          </Grid>
                          <Grid size={{ xs: 12, sm: 5 }}>
                            <TextField
                              label="Address Line"
                              placeholder="Office / Home / Relative address"
                              fullWidth
                              size="small"
                              value={addr.addressLine}
                              onChange={(e) =>
                                handleUpdateExtraAddress(
                                  addr.id,
                                  'addressLine',
                                  e.target.value
                                )
                              }
                            />
                          </Grid>
                          <Grid size={{ xs: 6, sm: 2 }}>
                            <TextField
                              label="City"
                              fullWidth
                              size="small"
                              value={addr.city ?? ''}
                              onChange={(e) =>
                                handleUpdateExtraAddress(addr.id, 'city', e.target.value)
                              }
                            />
                          </Grid>
                          <Grid size={{ xs: 6, sm: 2 }}>
                            <TextField
                              label="Pincode"
                              fullWidth
                              size="small"
                              value={addr.pincode ?? ''}
                              onChange={(e) =>
                                handleUpdateExtraAddress(
                                  addr.id,
                                  'pincode',
                                  e.target.value.replace(/\D/g, '').slice(0, 6)
                                )
                              }
                            />
                          </Grid>
                        </Grid>
                      </Paper>
                    ))}
                  </Stack>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<AddLocationAltIcon />}
                    disabled={additionalAddresses.length >= MAX_EXTRA_ADDRESSES}
                    onClick={handleAddExtraAddress}
                    sx={{ borderStyle: 'dashed' }}
                  >
                    Add Additional Address ({additionalAddresses.length}/{MAX_EXTRA_ADDRESSES})
                  </Button>
                </Box>
              </AccordionDetails>
            </Accordion>

            <Accordion variant="outlined" sx={{ borderRadius: '8px !important' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <BusinessIcon color="primary" fontSize="small" />
                  <Typography variant="subtitle2" fontWeight={700}>
                    Business Details
                  </Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Company Name"
                      fullWidth
                      size="small"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="GST Number"
                      fullWidth
                      size="small"
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                    />
                  </Grid>
                </Grid>
              </AccordionDetails>
            </Accordion>

            <Accordion variant="outlined" sx={{ borderRadius: '8px !important' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <ForumIcon color="primary" fontSize="small" />
                  <Typography variant="subtitle2" fontWeight={700}>
                    Communication Preferences
                  </Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      select
                      label="Communication Preference"
                      fullWidth
                      size="small"
                      value={communicationPreference}
                      onChange={(e) => setCommunicationPreference(e.target.value)}
                    >
                      <MenuItem value="WhatsApp">WhatsApp</MenuItem>
                      <MenuItem value="SMS">SMS</MenuItem>
                      <MenuItem value="Call">Phone Call</MenuItem>
                      <MenuItem value="Email">Email</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      select
                      label="Preferred Communication Language"
                      fullWidth
                      size="small"
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                    >
                      <MenuItem value="English">English</MenuItem>
                      <MenuItem value="Tamil">Tamil</MenuItem>
                      <MenuItem value="Hindi">Hindi</MenuItem>
                      <MenuItem value="Telugu">Telugu</MenuItem>
                      <MenuItem value="Kannada">Kannada</MenuItem>
                      <MenuItem value="Malayalam">Malayalam</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Internal Comments (staff only)"
                      placeholder="VIP customer, fraud alert, handling notes…"
                      fullWidth
                      multiline
                      minRows={2}
                      size="small"
                      value={internalComments}
                      onChange={(e) => setInternalComments(e.target.value)}
                    />
                  </Grid>
                </Grid>
              </AccordionDetails>
            </Accordion>

            <Accordion variant="outlined" sx={{ borderRadius: '8px !important' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <SettingsSuggestIcon color="primary" fontSize="small" />
                  <Typography variant="subtitle2" fontWeight={700}>
                    Profile & Services Setting
                  </Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Customer Classification"
                      fullWidth
                      size="small"
                      value={classification}
                      onChange={(e) => setClassification(e.target.value)}
                    >
                      <MenuItem value="Regular Customer">Regular Customer</MenuItem>
                      <MenuItem value="VIP">VIP</MenuItem>
                      <MenuItem value="Corporate">Corporate</MenuItem>
                      <MenuItem value="Wholesale">Wholesale</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Customer Status"
                      fullWidth
                      size="small"
                      value={customerStatus}
                      onChange={(e) => setCustomerStatus(e.target.value)}
                    >
                      <MenuItem value="Active">Active</MenuItem>
                      <MenuItem value="Inactive">Inactive</MenuItem>
                      <MenuItem value="Blocked">Blocked</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Area Service Zone"
                      fullWidth
                      size="small"
                      value={serviceZone}
                      onChange={(e) => setServiceZone(e.target.value)}
                    >
                      <MenuItem value="">Select service zone</MenuItem>
                      <MenuItem value="Zone A · Central">Zone A · Central</MenuItem>
                      <MenuItem value="Zone B · North">Zone B · North</MenuItem>
                      <MenuItem value="Zone C · South">Zone C · South</MenuItem>
                      <MenuItem value="Zone D · Outskirts">Zone D · Outskirts</MenuItem>
                    </TextField>
                  </Grid>
                </Grid>
              </AccordionDetails>
            </Accordion>

            <Accordion variant="outlined" sx={{ borderRadius: '8px !important' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <CardMembershipIcon color="primary" fontSize="small" />
                  <Typography variant="subtitle2" fontWeight={700}>
                    Customer & Membership
                  </Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Membership ID (optional)"
                      placeholder="e.g. MEM-00001"
                      fullWidth
                      size="small"
                      value={membershipId}
                      onChange={(e) => setMembershipId(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Specific Price List"
                      fullWidth
                      size="small"
                      value={priceList}
                      onChange={(e) => setPriceList(e.target.value)}
                    >
                      <MenuItem value="Standard">Standard</MenuItem>
                      <MenuItem value="Express">Express</MenuItem>
                      <MenuItem value="VIP">VIP</MenuItem>
                      <MenuItem value="Corporate">Corporate</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Order Preference"
                      fullWidth
                      size="small"
                      value={orderPreference}
                      onChange={(e) => setOrderPreference(e.target.value)}
                    >
                      <MenuItem value="Laundry">Laundry</MenuItem>
                      <MenuItem value="Dry Cleaning">Dry Cleaning</MenuItem>
                      <MenuItem value="Steam Iron">Steam Iron</MenuItem>
                      <MenuItem value="Mixed">Mixed</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Marketing Source"
                      fullWidth
                      size="small"
                      value={marketingSource}
                      onChange={(e) => setMarketingSource(e.target.value)}
                    >
                      <MenuItem value="Walk-in">Walk-in</MenuItem>
                      <MenuItem value="On-Call">On-Call</MenuItem>
                      <MenuItem value="Referral">Referral</MenuItem>
                      <MenuItem value="Instagram">Instagram</MenuItem>
                      <MenuItem value="Google">Google</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Default Discount (%)"
                      type="number"
                      fullWidth
                      size="small"
                      value={defaultDiscountPercent}
                      onChange={(e) => setDefaultDiscountPercent(e.target.value)}
                      slotProps={{ htmlInput: { min: 0, max: 100, step: 0.5 } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Referral Code (optional)"
                      placeholder="Enter referral code"
                      fullWidth
                      size="small"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value)}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Credit Limit (₹)"
                      type="number"
                      fullWidth
                      size="small"
                      helperText="Approved credit limit for postpaid customer orders."
                      value={creditLimit}
                      onChange={(e) => setCreditLimit(e.target.value)}
                      slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                    />
                  </Grid>
                </Grid>
              </AccordionDetails>
            </Accordion>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'divider' }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" size="large">
            {initialCustomer ? 'Update Customer' : 'Save Customer'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
