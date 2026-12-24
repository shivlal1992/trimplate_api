import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Tooltip,
  useMap,
} from 'react-leaflet';

import {
  Users,
  Wifi,
  WifiOff,
  MapPin,
  RefreshCw,
  Search,
  LocateFixed,
  Clock,
  Maximize,
  Minimize,
  Navigation,
  ShieldCheck,
} from 'lucide-react';

import {
  getAdminDeliveryLocations,
} from '../api/locationApi';

import 'leaflet/dist/leaflet.css';
import './LiveDeliveryTracking.css';

const DEFAULT_CENTER = [22.5726, 88.3639];
const REFRESH_INTERVAL = 15000;
const LOCATION_EXPIRY = 90000;

const isTrue = value =>
  value === true ||
  value === 1 ||
  value === '1';

function getLocation(partner, now) {
  const location = partner?.location;

  if (
    partner?.tracking_status !== 'live' ||
    !isTrue(partner?.is_available) ||
    !location ||
    location.latitude == null ||
    location.longitude == null
  ) {
    return null;
  }

  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);
  const receivedAt = Date.parse(location.received_at);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(receivedAt) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180 ||
    now - receivedAt >= LOCATION_EXPIRY
  ) {
    return null;
  }

  return {
    ...location,
    latitude,
    longitude,
  };
}

function getTrackingStatus(partner, now) {
  if (!isTrue(partner.is_available)) {
    return 'offline';
  }

  if (getLocation(partner, now)) {
    return 'live';
  }

  if (
    partner.tracking_status === 'waiting_or_stale' ||
    partner.tracking_status === 'live'
  ) {
    return 'stale';
  }

  return 'stopped';
}

const STATUS_LABELS = {
  live: 'Live Tracking',
  offline: 'Offline',
  stale: 'Waiting / Stale',
  stopped: 'Not Sharing',
};

function formatDate(value) {
  if (!value) return 'Not available';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Not available';
  }

  return date.toLocaleString('en-IN');
}

function MapController({
  focus,
  boundsRequest,
  locations,
  expanded,
}) {
  const map = useMap();
  const latestLocations = useRef(locations);

  latestLocations.current = locations;

  useEffect(() => {
    if (focus) {
      map.flyTo(
        [focus.latitude, focus.longitude],
        16,
        { duration: 0.7 }
      );
    }
  }, [map, focus]);

  useEffect(() => {
    const points = latestLocations.current.map(
      location => [
        location.latitude,
        location.longitude,
      ]
    );

    if (points.length === 1) {
      map.setView(points[0], 15);
    } else if (points.length > 1) {
      map.fitBounds(points, {
        padding: [45, 45],
        maxZoom: 15,
      });
    }
  }, [map, boundsRequest]);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => clearTimeout(timer);
  }, [map, expanded]);

  return null;
}

export default function LiveDeliveryTracking() {
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [selectedId, setSelectedId] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [now, setNow] = useState(Date.now());
  const [focus, setFocus] = useState(null);
  const [boundsRequest, setBoundsRequest] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const requestRef = useRef(null);
  const mountedRef = useRef(false);
  const firstFitRef = useRef(false);

  const loadLocations = useCallback(async () => {
    if (requestRef.current) return;

    const controller = new AbortController();

    requestRef.current = controller;

    setRefreshing(true);

    try {
      let page = 1;
      let lastPage = 1;
      const rows = [];

      do {
        const response =
          await getAdminDeliveryLocations(
            { page },
            controller.signal
          );

        const result = response.data?.data;

        if (!Array.isArray(result?.data)) {
          throw new Error(
            'Invalid location response'
          );
        }

        rows.push(...result.data);

        lastPage = Number(result.last_page || 1);
        page++;

      } while (
        page <= lastPage &&
        !controller.signal.aborted
      );

      if (
        !mountedRef.current ||
        controller.signal.aborted
      ) {
        return;
      }

      setPartners(rows);
      setNow(Date.now());
      setLastUpdated(new Date());
      setError('');

    } catch (err) {
      if (
        !mountedRef.current ||
        controller.signal.aborted
      ) {
        return;
      }

      // Do not display old locations after a failed request.
      setPartners([]);
      setFocus(null);
      setLastUpdated(null);

      setError(
        err.response?.status === 403 ||
        err.response?.status === 401
          ? 'You are not authorized to view delivery locations.'
          : 'Unable to load live locations. Please refresh.'
      );

    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;

        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    loadLocations();

    const refreshTimer = setInterval(() => {
      if (!document.hidden) {
        loadLocations();
      }
    }, REFRESH_INTERVAL);

    const clockTimer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    function handleVisibility() {
      if (document.hidden) {
        requestRef.current?.abort();
        requestRef.current = null;

        setPartners([]);
        setFocus(null);
        setLastUpdated(null);
      } else {
        loadLocations();
      }
    }

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      mountedRef.current = false;

      clearInterval(refreshTimer);
      clearInterval(clockTimer);

      requestRef.current?.abort();
      requestRef.current = null;

      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };
  }, [loadLocations]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setExpanded(false);
      }
    }

    document.addEventListener(
      'keydown',
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        'keydown',
        handleKeyDown
      );
    };
  }, []);

  const summary = useMemo(() => ({
    total: partners.length,

    online: partners.filter(
      p => isTrue(p.is_available)
    ).length,

    offline: partners.filter(
      p => !isTrue(p.is_available)
    ).length,

    live: partners.filter(
      p => getTrackingStatus(p, now) === 'live'
    ).length,

    stale: partners.filter(
      p => getTrackingStatus(p, now) === 'stale'
    ).length,

  }), [partners, now]);

  const filteredPartners = useMemo(() => {
    const query = search.trim().toLowerCase();

    return partners.filter(partner => {
      const status = getTrackingStatus(
        partner,
        now
      );

      const matchesSearch =
        `${partner.name || ''} ${partner.delivery_partner_id}`
          .toLowerCase()
          .includes(query);

      const matchesFilter =
        filter === 'all' ||
        (
          filter === 'online' &&
          isTrue(partner.is_available)
        ) ||
        filter === status;

      return matchesSearch && matchesFilter;
    });
  }, [partners, search, filter, now]);

  const liveLocations = useMemo(() =>
    filteredPartners.flatMap(partner => {
      const location = getLocation(partner, now);

      return location
        ? [{ partner, ...location }]
        : [];
    }),
    [filteredPartners, now]
  );

  useEffect(() => {
    if (
      !firstFitRef.current &&
      liveLocations.length > 0
    ) {
      firstFitRef.current = true;

      setBoundsRequest(value => value + 1);
    }
  }, [liveLocations.length]);

  const selectedPartner = partners.find(
    p => p.delivery_partner_id === selectedId
  );

  const selectedLocation = getLocation(
    selectedPartner,
    now
  );

  function selectPartner(partner) {
    setSelectedId(partner.delivery_partner_id);

    const location = getLocation(partner, now);

    if (location) {
      setFocus({
        latitude: location.latitude,
        longitude: location.longitude,
      });
    } else {
      setFocus(null);
    }
  }

  const cards = [
    {
      label: 'Active Accounts',
      value: summary.total,
      icon: Users,
      filter: 'all',
      color: 'green',
    },
    {
      label: 'Online Partners',
      value: summary.online,
      icon: Wifi,
      filter: 'online',
      color: 'green',
    },
    {
      label: 'Live Tracking',
      value: summary.live,
      icon: MapPin,
      filter: 'live',
      color: 'blue',
    },
    {
      label: 'Offline Partners',
      value: summary.offline,
      icon: WifiOff,
      filter: 'offline',
      color: 'gray',
    },
    {
      label: 'Waiting / Stale',
      value: summary.stale,
      icon: Clock,
      filter: 'stale',
      color: 'orange',
    },
  ];

  return (
    <main className="content tp-live-tracking">

      <div className="page-heading">
        <div>
          <h1>Live Delivery Tracking</h1>
          <p>
            Monitor active delivery partner locations
            in real time.
          </p>
        </div>

        <button
          className="outline-btn"
          onClick={loadLocations}
          disabled={refreshing}
        >
          <RefreshCw
            size={17}
            className={
              refreshing ? 'tp-live-spin' : ''
            }
          />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="tp-live-privacy">
        <ShieldCheck size={21} />

        <span>
          Locations are available only while partners
          are online, actively delivering and sharing
          their GPS location.
        </span>
      </div>

      {error && (
        <div className="error-box">
          {error}
        </div>
      )}

      <div className="tp-live-stats">
        {cards.map(card => {
          const Icon = card.icon;

          return (
            <button
              key={card.filter}
              type="button"
              onClick={() => setFilter(card.filter)}
              className={
                `tp-live-stat ${
                  filter === card.filter
                    ? 'selected'
                    : ''
                }`
              }
            >
              <div
                className={
                  `tp-live-stat-icon ${card.color}`
                }
              >
                <Icon size={24} />
              </div>

              <span>{card.label}</span>

              <strong>
                {loading || error ? '—' : card.value}
              </strong>
            </button>
          );
        })}
      </div>

      <div className="tp-live-layout">

        <section className="panel tp-live-partners">

          <div className="tp-live-panel-heading">
            <h2>Delivery Partners</h2>
            <p>
              {filteredPartners.length} partners found
            </p>
          </div>

          <div className="tp-live-filters">

            <div className="tp-live-search">
              <Search size={18} />

              <input
                type="search"
                placeholder="Search partner..."
                aria-label="Search delivery partners"
                value={search}
                onChange={event =>
                  setSearch(event.target.value)
                }
              />
            </div>

            <select
              aria-label="Tracking status filter"
              value={filter}
              onChange={event =>
                setFilter(event.target.value)
              }
            >
              <option value="all">All Partners</option>
              <option value="online">Online</option>
              <option value="live">Live Tracking</option>
              <option value="offline">Offline</option>
              <option value="stale">Waiting / Stale</option>
              <option value="stopped">Not Sharing</option>
            </select>

          </div>

          <div className="tp-live-partner-list">

            {loading ? (
              <div className="empty-state">
                <RefreshCw
                  size={30}
                  className="tp-live-spin"
                />
                <p>Loading partners...</p>
              </div>
            ) : filteredPartners.length === 0 ? (
              <div className="empty-state">
                <Users size={35} />
                <p>No partners found.</p>
              </div>
            ) : (
              filteredPartners.map(partner => {
                const status = getTrackingStatus(
                  partner,
                  now
                );

                return (
                  <button
                    type="button"
                    key={partner.delivery_partner_id}
                    className={
                      `tp-live-partner ${
                        selectedId ===
                        partner.delivery_partner_id
                          ? 'selected'
                          : ''
                      }`
                    }
                    onClick={() =>
                      selectPartner(partner)
                    }
                  >
                    <div className="tp-live-avatar">
                      {(partner.name || 'P')
                        .charAt(0)
                        .toUpperCase()}
                    </div>

                    <div className="tp-live-partner-info">
                      <strong>{partner.name}</strong>

                      <small>
                        Partner #{partner.delivery_partner_id}
                      </small>

                      <span
                        className={
                          `tp-live-badge ${status}`
                        }
                      >
                        <i />
                        {STATUS_LABELS[status]}
                      </span>
                    </div>

                    {status === 'live' && (
                      <LocateFixed
                        size={19}
                        className="tp-live-green"
                      />
                    )}
                  </button>
                );
              })
            )}

          </div>

        </section>

        <section
          className={
            `panel tp-live-map-panel ${
              expanded ? 'expanded' : ''
            }`
          }
        >

          <div className="tp-live-map-heading">

            <div>
              <h2>
                <MapPin size={21} />
                Live Delivery Map
              </h2>

              <p>
                {liveLocations.length} visible live locations
              </p>
            </div>

            <div className="tp-live-map-actions">

              <button
                className="outline-btn"
                disabled={!liveLocations.length}
                onClick={() =>
                  setBoundsRequest(value => value + 1)
                }
              >
                <LocateFixed size={17} />
                Fit Map
              </button>

              <button
                className="outline-btn"
                aria-label={
                  expanded
                    ? 'Exit expanded map'
                    : 'Expand map'
                }
                onClick={() =>
                  setExpanded(value => !value)
                }
              >
                {expanded
                  ? <Minimize size={18} />
                  : <Maximize size={18} />}
              </button>

            </div>
          </div>

          <div className="tp-live-map-wrapper">

            <MapContainer
              center={DEFAULT_CENTER}
              zoom={11}
              scrollWheelZoom={true}
              className="tp-live-map"
            >

              <TileLayer
                attribution={
                  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                }
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
              />

              <MapController
                focus={focus}
                locations={liveLocations}
                boundsRequest={boundsRequest}
                expanded={expanded}
              />

              {liveLocations.map(location => (
                <CircleMarker
                  key={
                    location.partner.delivery_partner_id
                  }
                  center={[
                    location.latitude,
                    location.longitude,
                  ]}
                  radius={11}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 3,
                    fillColor: '#008747',
                    fillOpacity: 1,
                  }}
                  eventHandlers={{
                    click: () =>
                      selectPartner(location.partner),
                  }}
                >

                  <Tooltip direction="top">
                    {location.partner.name}
                  </Tooltip>

                  <Popup>
                    <div className="tp-live-popup">

                      <strong>
                        {location.partner.name}
                      </strong>

                      <p>Live Location Sharing</p>

                      <p>
                        Accuracy:{' '}
                        {location.accuracy != null
                          ? `${Number(location.accuracy).toFixed(1)} m`
                          : 'Unavailable'}
                      </p>

                      <p>
                        Speed:{' '}
                        {location.speed != null
                          ? `${(Number(location.speed) * 3.6).toFixed(1)} km/h`
                          : 'Unavailable'}
                      </p>

                      <p>
                        Updated:{' '}
                        {formatDate(location.received_at)}
                      </p>

                    </div>
                  </Popup>

                </CircleMarker>
              ))}

            </MapContainer>

            {!liveLocations.length && (
              <div className="tp-live-map-message">
                <MapPin size={19} />

                {loading
                  ? 'Loading live locations...'
                  : 'No live locations to display'}
              </div>
            )}

          </div>

          <div className="tp-live-map-footer">
            <span>
              <span className="tp-live-legend-dot" />
              Active GPS Location
            </span>

            <span>
              <RefreshCw size={14} />
              Auto refresh: 15 seconds
            </span>
          </div>

        </section>

      </div>

      {selectedPartner && (
        <section className="panel tp-live-details">

          <div className="tp-live-detail-heading">

            <div className="tp-live-avatar">
              {(selectedPartner.name || 'P')
                .charAt(0)
                .toUpperCase()}
            </div>

            <div>
              <h2>{selectedPartner.name}</h2>
              <p>
                Partner #{selectedPartner.delivery_partner_id}
              </p>
            </div>

            <span
              className={
                `tp-live-badge ${getTrackingStatus(
                  selectedPartner,
                  now
                )}`
              }
            >
              <i />
              {STATUS_LABELS[
                getTrackingStatus(selectedPartner, now)
              ]}
            </span>

          </div>

          {selectedLocation ? (
            <div className="tp-live-detail-grid">

              <div>
                <span>Latitude</span>
                <strong>
                  {selectedLocation.latitude.toFixed(6)}
                </strong>
              </div>

              <div>
                <span>Longitude</span>
                <strong>
                  {selectedLocation.longitude.toFixed(6)}
                </strong>
              </div>

              <div>
                <span>GPS Accuracy</span>
                <strong>
                  {selectedLocation.accuracy != null
                    ? `${Number(selectedLocation.accuracy).toFixed(1)} m`
                    : 'Unavailable'}
                </strong>
              </div>

              <div>
                <span>Current Speed</span>
                <strong>
                  {selectedLocation.speed != null
                    ? `${(Number(selectedLocation.speed) * 3.6).toFixed(1)} km/h`
                    : 'Unavailable'}
                </strong>
              </div>

              <div>
                <span>Heading</span>
                <strong>
                  {selectedLocation.heading != null
                    ? `${Number(selectedLocation.heading).toFixed(0)}°`
                    : 'Unavailable'}
                </strong>
              </div>

              <div>
                <span>Last GPS Update</span>
                <strong>
                  {formatDate(selectedLocation.received_at)}
                </strong>
              </div>

            </div>
          ) : (
            <div className="tp-live-unavailable">
              <Navigation size={21} />
              This partner is not currently sharing
              a valid live location.
            </div>
          )}

        </section>
      )}

      <div className="tp-live-bottom">
        <Clock size={15} />

        {lastUpdated
          ? `Last refreshed: ${formatDate(lastUpdated)}`
          : 'Waiting for server update'}

        <span>
          • Locations expire after 90 seconds.
        </span>
      </div>

    </main>
  );
}